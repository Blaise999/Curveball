// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title CurveballMarket
/// @notice On-chain resale for CurveballNFT (or any ERC-721). A seller lists at
///         a price; a buyer pays that price; the contract takes a platform fee
///         and forwards the rest to the seller, atomically with the transfer.
///
/// This is where the resale profit lives, and it is charged honestly: the fee
/// is a fixed basis-point cut set by the owner, taken inside the same
/// transaction that moves the NFT and the ETH. There is no path that records a
/// sale without the sale happening — a purchase is a real transfer or it
/// reverts. The activity feed reads `Sold` events, so it can only ever show
/// trades that actually settled.
///
/// Escrow model: listing transfers the NFT into this contract, so a buy can't
/// fail on a missing approval and a seller can't sell the same token out from
/// under a pending buyer. Sellers can cancel and get the token back any time
/// before it sells.
///
/// UNAUDITED reference implementation.
contract CurveballMarket is Ownable, ReentrancyGuard, IERC721Receiver {
    struct Listing {
        address seller;
        address nft;
        uint256 tokenId;
        uint256 price;   // wei the buyer pays
        bool    active;
    }

    /// @notice Platform fee in basis points. 250 = 2.5%. Capped so the owner
    ///         can never set a confiscatory fee on sellers mid-listing.
    uint16 public feeBps;
    uint16 public constant MAX_FEE_BPS = 1000; // 10% ceiling, hardcoded

    address public treasury;

    uint256 public nextListingId = 1;
    mapping(uint256 => Listing) public listings;
    mapping(address => mapping(uint256 => uint256)) public activeListing;

    event Listed(uint256 indexed id, address indexed seller, address indexed nft, uint256 tokenId, uint256 price);
    event Sold(uint256 indexed id, address indexed buyer, address indexed seller, uint256 price, uint256 fee);
    event Cancelled(uint256 indexed id);
    event PriceChanged(uint256 indexed id, uint256 oldPrice, uint256 newPrice);
    event FeeUpdated(uint16 oldBps, uint16 newBps);
    event TreasuryUpdated(address oldTreasury, address newTreasury);

    constructor(address _treasury, uint16 _feeBps) Ownable(msg.sender) {
        require(_treasury != address(0), "zero treasury");
        require(_feeBps <= MAX_FEE_BPS, "fee too high");
        treasury = _treasury;
        feeBps = _feeBps;
    }

    // ── Selling ───────────────────────────────────────────────────────────

    /// @notice List an NFT. The token is escrowed here until it sells or you
    ///         cancel. Requires approval for this contract first.
    function list(address nft, uint256 tokenId, uint256 price) external nonReentrant returns (uint256 id) {
        require(price > 0, "zero price");

        require(activeListing[nft][tokenId] == 0, "already listed");
        id = nextListingId++;
        activeListing[nft][tokenId] = id;
        listings[id] = Listing({
            seller: msg.sender,
            nft: nft,
            tokenId: tokenId,
            price: price,
            active: true
        });

        // Pull the NFT into escrow. Reverts if not approved/owned.
        IERC721(nft).transferFrom(msg.sender, address(this), tokenId);

        emit Listed(id, msg.sender, nft, tokenId, price);
    }

    function changePrice(uint256 id, uint256 newPrice) external {
        Listing storage l = listings[id];
        require(l.active, "not active");
        require(l.seller == msg.sender, "not seller");
        require(newPrice > 0, "zero price");
        emit PriceChanged(id, l.price, newPrice);
        l.price = newPrice;
    }

    function cancel(uint256 id) external nonReentrant {
        Listing storage l = listings[id];
        require(l.active, "not active");
        require(l.seller == msg.sender, "not seller");

        l.active = false;
        delete activeListing[l.nft][l.tokenId];
        IERC721(l.nft).transferFrom(address(this), l.seller, l.tokenId);
        emit Cancelled(id);
    }

    // ── Buying ────────────────────────────────────────────────────────────

    /// @notice Buy a listed NFT. Pays the seller minus the platform fee and
    ///         transfers the token to the buyer, all or nothing.
    function buy(uint256 id) external payable nonReentrant {
        Listing storage l = listings[id];
        require(l.active, "not active");
        require(msg.value == l.price, "wrong price");
        require(msg.sender != l.seller, "seller is buyer");

        l.active = false;
        delete activeListing[l.nft][l.tokenId];

        uint256 fee = (l.price * feeBps) / 10_000;
        uint256 toSeller = l.price - fee;

        address seller = l.seller;
        address nft = l.nft;
        uint256 tokenId = l.tokenId;

        IERC721(nft).transferFrom(address(this), msg.sender, tokenId);

        if (fee > 0) _send(treasury, fee);
        _send(seller, toSeller);

        emit Sold(id, msg.sender, seller, l.price, fee);
    }

    // ── Admin (fee + treasury only) ─────────────────────────────────────────

    function setFee(uint16 newBps) external onlyOwner {
        require(newBps <= MAX_FEE_BPS, "fee too high");
        emit FeeUpdated(feeBps, newBps);
        feeBps = newBps;
    }

    function setTreasury(address newTreasury) external onlyOwner {
        require(newTreasury != address(0), "zero treasury");
        emit TreasuryUpdated(treasury, newTreasury);
        treasury = newTreasury;
    }

    function _send(address to, uint256 amount) internal {
        (bool ok, ) = payable(to).call{value: amount}("");
        require(ok, "eth send failed");
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }
}
