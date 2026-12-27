// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title CurveballNFT
/// @notice Open-mint ERC-721. Anyone pays a flat fee to mint their own NFT; the
///         fee goes to the treasury and the minter is recorded as the permanent
///         creator. Adapted from the Aurora reference, kept to the parts that
///         touch the chain — mint, fee, treasury, per-token creator.
///
/// Every mint here is a real ERC-721 to the caller's own wallet, signed by the
/// caller. There is no server-side "mint" that writes a row without a
/// transaction: if it isn't on-chain, it didn't happen, and the activity feed
/// only shows what this contract actually emitted.
///
/// UNAUDITED reference implementation.
contract CurveballNFT is ERC721, Ownable, ReentrancyGuard {
    uint256 public totalMinted;
    uint256 public mintFee;
    address public treasury;
    bool    public mintActive = true;

    mapping(uint256 => string)  private _tokenURIs;
    mapping(uint256 => address) public  creators;

    event Created(address indexed creator, uint256 indexed tokenId, string metadataURI, uint256 feePaid);
    event MintFeeUpdated(uint256 oldFee, uint256 newFee);
    event TreasuryUpdated(address oldTreasury, address newTreasury);
    event MintToggled(bool active);

    constructor(
        address _treasury,
        uint256 _mintFee,
        string memory _name,
        string memory _symbol
    ) ERC721(_name, _symbol) Ownable(msg.sender) {
        require(_treasury != address(0), "zero treasury");
        treasury = _treasury;
        mintFee = _mintFee;
    }

    // ── Mint ────────────────────────────────────────────────────────────────

    /// @notice Mint an NFT to the caller. Caller is both owner and creator.
    /// @param metadataURI full URI for this token's metadata JSON.
    function createNft(string calldata metadataURI) external payable nonReentrant {
        require(mintActive, "minting paused");
        require(msg.value == mintFee, "wrong fee");
        require(bytes(metadataURI).length > 0, "empty uri");

        uint256 id = ++totalMinted;
        _safeMint(msg.sender, id);
        _tokenURIs[id] = metadataURI;
        creators[id] = msg.sender;

        (bool ok, ) = payable(treasury).call{value: msg.value}("");
        require(ok, "fee transfer failed");

        emit Created(msg.sender, id, metadataURI, msg.value);
    }

    // ── Views ─────────────────────────────────────────────────────────────

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return _tokenURIs[tokenId];
    }

    function creatorOf(uint256 tokenId) external view returns (address) {
        _requireOwned(tokenId);
        return creators[tokenId];
    }

    function totalSupply() external view returns (uint256) {
        return totalMinted;
    }

    // ── Admin (treasury + fee only; no power over who can mint or trade) ────

    function setMintFee(uint256 newFee) external onlyOwner {
        emit MintFeeUpdated(mintFee, newFee);
        mintFee = newFee;
    }

    function setTreasury(address newTreasury) external onlyOwner {
        require(newTreasury != address(0), "zero treasury");
        emit TreasuryUpdated(treasury, newTreasury);
        treasury = newTreasury;
    }

    function toggleMint() external onlyOwner {
        mintActive = !mintActive;
        emit MintToggled(mintActive);
    }
}
