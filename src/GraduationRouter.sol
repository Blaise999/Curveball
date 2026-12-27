// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

interface IWETH is IERC20 {
    function deposit() external payable;
}

interface IUniswapV3Factory {
    function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address);
    function createPool(address tokenA, address tokenB, uint24 fee) external returns (address);
}

interface IUniswapV3Pool {
    function initialize(uint160 sqrtPriceX96) external;
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool);
}

interface INonfungiblePositionManager {
    struct MintParams {
        address token0;
        address token1;
        uint24  fee;
        int24   tickLower;
        int24   tickUpper;
        uint256 amount0Desired;
        uint256 amount1Desired;
        uint256 amount0Min;
        uint256 amount1Min;
        address recipient;
        uint256 deadline;
    }
    function mint(MintParams calldata params)
        external payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1);
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
}

/// @title GraduationRouter
/// @notice Deploys a graduated token's Uniswap v3 pool and permanently disposes
///         of the LP position.
///
/// ---------------------------------------------------------------------------
/// "Burning LP" does NOT freeze the ETH. It means the deployer cannot withdraw
/// the initial liquidity out from under holders - a real guarantee, worth
/// stating. It does not mean the ETH is locked: anyone holding the token can
/// still sell into the pool and take ETH out. Use the true version in your copy.
/// ---------------------------------------------------------------------------
///
/// The pool is initialised from its seeded asset ratio. Get this wrong and
/// the first bot in the block takes the gap, paid for by everyone who bought on
/// the curve. See `_sqrtPriceX96`.
///
/// UNAUDITED.
contract GraduationRouter {
    address public constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;

    /// @notice 1% tier, tickSpacing 200. Full range aligned to that spacing.
    uint24 public constant POOL_FEE   = 10000;
    int24  public constant TICK_LOWER = -887200;
    int24  public constant TICK_UPPER =  887200;

    address public immutable launchpad;
    IUniswapV3Factory public immutable factory;
    INonfungiblePositionManager public immutable positionManager;
    IWETH public immutable weth;

    event PoolCreated(
        address indexed token, address pool, uint256 tokenId, uint256 ethAmount, uint256 tokenAmount
    );

    error OnlyLaunchpad();
    error EmptyGraduation();

    modifier onlyLaunchpad() {
        if (msg.sender != launchpad) revert OnlyLaunchpad();
        _;
    }

    constructor(address _launchpad, address _factory, address _positionManager, address _weth) {
        launchpad = _launchpad;
        factory = IUniswapV3Factory(_factory);
        positionManager = INonfungiblePositionManager(_positionManager);
        weth = IWETH(_weth);
    }

    function graduate(address token, uint256 tokenAmount) external payable onlyLaunchpad {
        if (msg.value == 0 || tokenAmount == 0) revert EmptyGraduation();

        weth.deposit{value: msg.value}();

        (address token0, address token1) =
            token < address(weth) ? (token, address(weth)) : (address(weth), token);

        (uint256 amount0, uint256 amount1) =
            token0 == token ? (tokenAmount, msg.value) : (msg.value, tokenAmount);

        address pool = factory.getPool(token0, token1, POOL_FEE);
        if (pool == address(0)) pool = factory.createPool(token0, token1, POOL_FEE);

        (uint160 existing,,,,,,) = IUniswapV3Pool(pool).slot0();
        if (existing == 0) IUniswapV3Pool(pool).initialize(_sqrtPriceX96(amount0, amount1));

        IERC20(token).approve(address(positionManager), tokenAmount);
        weth.approve(address(positionManager), msg.value);

        (uint256 tokenId,, uint256 used0, uint256 used1) = positionManager.mint(
            INonfungiblePositionManager.MintParams({
                token0: token0,
                token1: token1,
                fee: POOL_FEE,
                tickLower: TICK_LOWER,
                tickUpper: TICK_UPPER,
                amount0Desired: amount0,
                amount1Desired: amount1,
                // Full-range mint at the price we just set, so both sides are
                // consumed near-fully. 1% absorbs tick rounding.
                amount0Min: (amount0 * 99) / 100,
                amount1Min: (amount1 * 99) / 100,
                recipient: address(this),
                deadline: block.timestamp
            })
        );

        // Dispose of the position before sweeping dust, so a revert in the sweep
        // can never leave a live position owned by this contract.
        positionManager.safeTransferFrom(address(this), BURN_ADDRESS, tokenId);

        _sweepDust(token, token0, amount0, amount1, used0, used1);

        emit PoolCreated(token, pool, tokenId, msg.value, tokenAmount);
    }

    /// @dev Tick-rounding leftovers are burned, not kept. The platform quietly
    ///      accumulating a token position in every graduated coin is precisely
    ///      the undisclosed insider allocation this codebase exists to not have.
    function _sweepDust(
        address token,
        address token0,
        uint256 amount0,
        uint256 amount1,
        uint256 used0,
        uint256 used1
    ) internal {
        uint256 leftToken = token0 == token ? amount0 - used0 : amount1 - used1;
        uint256 leftWeth  = token0 == token ? amount1 - used1 : amount0 - used0;
        if (leftToken > 0) IERC20(token).transfer(BURN_ADDRESS, leftToken);
        if (leftWeth  > 0) weth.transfer(BURN_ADDRESS, leftWeth);
    }

    /// @notice sqrt(amount1 / amount0) * 2^96.
    /// @dev Full precision multiplication supports either token ordering.
    function _sqrtPriceX96(uint256 amount0, uint256 amount1) internal pure returns (uint160) {
        uint256 root = Math.sqrt(Math.mulDiv(amount1, uint256(1) << 192, amount0));
        require(root <= type(uint160).max, "sqrtPrice overflow");
        return uint160(root);
    }

    function _sqrt(uint256 x) internal pure returns (uint256 z) {
        if (x == 0) return 0;
        z = x;
        uint256 y = (x >> 1) + 1;
        while (y < z) {
            z = y;
            y = (x / y + y) >> 1;
        }
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    receive() external payable {}
}
