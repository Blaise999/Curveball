// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CurveballNFT} from "../src/CurveballNFT.sol";
import {CurveballMarket} from "../src/CurveballMarket.sol";

contract NFTTest is Test {
    CurveballNFT nft;
    CurveballMarket market;

    address owner    = address(this);
    address treasury = address(0xT);
    address alice    = address(0xA1);
    address bob      = address(0xB1);

    uint256 constant MINT_FEE = 0.002 ether;

    function setUp() public {
        nft = new CurveballNFT(treasury, MINT_FEE, "Curveball", "CURVE");
        market = new CurveballMarket(treasury, 250); // 2.5%
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    // ── mint ─────────────────────────────────────────────────────────────

    function test_mintChargesFeeToTreasury() public {
        uint256 before = treasury.balance;
        vm.prank(alice);
        nft.createNft{value: MINT_FEE}("ipfs://a");
        assertEq(treasury.balance - before, MINT_FEE);
        assertEq(nft.ownerOf(1), alice);
        assertEq(nft.creators(1), alice);
        assertEq(nft.tokenURI(1), "ipfs://a");
    }

    function test_mintRejectsWrongFee() public {
        vm.prank(alice);
        vm.expectRevert("wrong fee");
        nft.createNft{value: MINT_FEE - 1}("ipfs://a");
    }

    function test_mintRejectsWhenPaused() public {
        nft.toggleMint();
        vm.prank(alice);
        vm.expectRevert("minting paused");
        nft.createNft{value: MINT_FEE}("ipfs://a");
    }

    function test_onlyOwnerSetsFee() public {
        vm.prank(alice);
        vm.expectRevert();
        nft.setMintFee(1 ether);

        nft.setMintFee(0.005 ether);
        assertEq(nft.mintFee(), 0.005 ether);
    }

    // ── market ───────────────────────────────────────────────────────────

    function _mintTo(address who) internal returns (uint256 id) {
        vm.prank(who);
        nft.createNft{value: MINT_FEE}("ipfs://x");
        id = nft.totalMinted();
    }

    function test_listEscrowsAndBuySettles() public {
        uint256 id = _mintTo(alice);

        vm.startPrank(alice);
        nft.approve(address(market), id);
        uint256 listingId = market.list(address(nft), id, 1 ether);
        vm.stopPrank();

        // NFT is escrowed in the market
        assertEq(nft.ownerOf(id), address(market));

        uint256 sellerBefore = alice.balance;
        uint256 treasuryBefore = treasury.balance;

        vm.prank(bob);
        market.buy{value: 1 ether}(listingId);

        // buyer owns it
        assertEq(nft.ownerOf(id), bob);
        // 2.5% to treasury, rest to seller
        assertEq(treasury.balance - treasuryBefore, 0.025 ether);
        assertEq(alice.balance - sellerBefore, 0.975 ether);
    }

    function test_buyRejectsWrongPrice() public {
        uint256 id = _mintTo(alice);
        vm.startPrank(alice);
        nft.approve(address(market), id);
        uint256 listingId = market.list(address(nft), id, 1 ether);
        vm.stopPrank();

        vm.prank(bob);
        vm.expectRevert("wrong price");
        market.buy{value: 0.9 ether}(listingId);
    }

    function test_cancelReturnsNft() public {
        uint256 id = _mintTo(alice);
        vm.startPrank(alice);
        nft.approve(address(market), id);
        uint256 listingId = market.list(address(nft), id, 1 ether);
        market.cancel(listingId);
        vm.stopPrank();
        assertEq(nft.ownerOf(id), alice);
    }

    function test_nonSellerCannotCancel() public {
        uint256 id = _mintTo(alice);
        vm.startPrank(alice);
        nft.approve(address(market), id);
        uint256 listingId = market.list(address(nft), id, 1 ether);
        vm.stopPrank();

        vm.prank(bob);
        vm.expectRevert("not seller");
        market.cancel(listingId);
    }

    function test_feeCapEnforced() public {
        vm.expectRevert("fee too high");
        new CurveballMarket(treasury, 1001);

        vm.expectRevert("fee too high");
        market.setFee(1001);
    }

    function test_soldListingCannotBeBoughtTwice() public {
        uint256 id = _mintTo(alice);
        vm.startPrank(alice);
        nft.approve(address(market), id);
        uint256 listingId = market.list(address(nft), id, 1 ether);
        vm.stopPrank();

        vm.prank(bob);
        market.buy{value: 1 ether}(listingId);

        vm.deal(address(0xC1), 2 ether);
        vm.prank(address(0xC1));
        vm.expectRevert("not active");
        market.buy{value: 1 ether}(listingId);
    }
}
