// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
interface IFeeSource {
    function claimable(address) external view returns (uint256);
    function claim() external;
}
/// @notice Nontransferable 1-wei principal shares, separately accounted fee rewards.
/// Sync before every share change prevents new deposits taking already accrued fees.
contract FeeVault is ReentrancyGuard {
    IFeeSource public immutable source;
    address public immutable treasury;
    uint256 public totalDeposited;
    uint256 public accRewardPerShare;
    uint256 private constant SCALE = 1e27;
    mapping(address => uint256) public shares;
    mapping(address => uint256) public rewardDebt;
    mapping(address => uint256) public rewards;
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event RewardClaimed(address indexed user, uint256 amount);
    event FeesSynced(uint256 amount);
    constructor(address pad, address treasury_) {
        require(pad != address(0) && treasury_ != address(0), "zero address");
        source = IFeeSource(pad); treasury = treasury_;
    }
    receive() external payable { require(msg.sender == address(source), "source only"); }
    function _sync() private {
        uint256 amount = source.claimable(address(this));
        if (amount == 0) return;
        source.claim();
        if (totalDeposited == 0) rewards[treasury] += amount;
        else accRewardPerShare += amount * SCALE / totalDeposited;
        emit FeesSynced(amount);
    }
    function sync() external nonReentrant { _sync(); }
    function _accrue(address user) private {
        rewards[user] += shares[user] * accRewardPerShare / SCALE - rewardDebt[user];
    }
    function deposit() external payable nonReentrant {
        require(msg.value > 0, "zero deposit");
        _sync(); _accrue(msg.sender);
        totalDeposited += msg.value; shares[msg.sender] += msg.value;
        rewardDebt[msg.sender] = shares[msg.sender] * accRewardPerShare / SCALE;
        emit Deposited(msg.sender, msg.value);
    }
    function withdraw(uint256 amount) external nonReentrant {
        require(amount > 0 && amount <= shares[msg.sender], "invalid amount");
        _sync(); _accrue(msg.sender);
        totalDeposited -= amount; shares[msg.sender] -= amount;
        rewardDebt[msg.sender] = shares[msg.sender] * accRewardPerShare / SCALE;
        _send(msg.sender, amount); emit Withdrawn(msg.sender, amount);
    }
    function pending(address user) external view returns (uint256) {
        uint256 index = accRewardPerShare;
        if (totalDeposited > 0) index += source.claimable(address(this)) * SCALE / totalDeposited;
        return rewards[user] + shares[user] * index / SCALE - rewardDebt[user];
    }
    function claim() external nonReentrant {
        _sync(); _accrue(msg.sender);
        rewardDebt[msg.sender] = shares[msg.sender] * accRewardPerShare / SCALE;
        uint256 amount = rewards[msg.sender]; require(amount > 0, "nothing to claim");
        rewards[msg.sender] = 0; _send(msg.sender, amount); emit RewardClaimed(msg.sender, amount);
    }
    function _send(address to, uint256 amount) private {
        (bool ok,) = payable(to).call{value: amount}(""); require(ok, "send failed");
    }
}
