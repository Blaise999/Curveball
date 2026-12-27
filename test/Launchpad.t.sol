// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Launchpad} from "../src/Launchpad.sol";
import {CurveToken} from "../src/CurveToken.sol";
import {IGraduationRouter} from "../src/Launchpad.sol";

contract MockRouter is IGraduationRouter {
    uint256 public ethReceived;
    uint256 public tokensReceived;
    function graduate(address, uint256 tokenAmount) external payable {
        ethReceived += msg.value;
        tokensReceived += tokenAmount;
    }
}

contract LaunchpadTest is Test {
    Launchpad pad;
    MockRouter router;

    address treasury = address(0x70);
    address creator  = address(0xC1);
    address alice    = address(0xA1);
    address bob      = address(0xB1);
    address whale    = address(0x71);

    address token;

    function setUp() public {
        router = new MockRouter();
        pad = new Launchpad(treasury, address(router));

        vm.deal(creator, 100 ether);
        vm.deal(alice,   100 ether);
        vm.deal(bob,     100 ether);
        vm.deal(whale,   100 ether);

        vm.prank(creator);
        token = pad.create("Test", "TEST", "ipfs://x", address(0));

        // clear the anti-snipe window for most tests
        vm.roll(block.number + 5);
    }

    function test_twoTierReferralSplitsPlatformShare() public {
        vm.prank(whale);
        pad.create("Referral", "REF", "ipfs://ref", bob); // whale -> bob
        vm.prank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, whale); // alice -> whale
        assertEq(pad.claimable(whale), 0.003 ether);
        assertEq(pad.claimable(bob), 0.0005 ether);
        assertEq(pad.claimable(treasury), 0.0045 ether);
        assertEq(pad.claimable(creator), 0.002 ether);
    }

    function test_noSecondTierKeepsFullPlatformShare() public {
        vm.prank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, whale);
        assertEq(pad.claimable(treasury), 0.005 ether);
        assertEq(pad.claimable(bob), 0);
    }

    // ── curve math ──────────────────────────────────────────────────────────

    function test_priceRisesWithSupply() public {
        vm.prank(alice);
        pad.buy{value: 0.5 ether}(token, 0, block.timestamp, address(0));
        uint256 aliceGot = CurveToken(token).balanceOf(alice);

        vm.prank(bob);
        pad.buy{value: 0.5 ether}(token, 0, block.timestamp, address(0));
        uint256 bobGot = CurveToken(token).balanceOf(bob);

        assertLt(bobGot, aliceGot, "later buyer must receive fewer tokens");
    }

    function test_buyThenSellLosesOnlyFees() public {
        vm.startPrank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, address(0));
        uint256 got = CurveToken(token).balanceOf(alice);
        CurveToken(token).approve(address(pad), got);

        uint256 before = alice.balance;
        pad.sell(token, got, 0, block.timestamp);
        uint256 recovered = alice.balance - before;
        vm.stopPrank();

        // two 1% fees on a round trip
        assertApproxEqRel(recovered, 0.98 ether, 0.005e18);
    }

    function test_sellRevertsWithoutApproval() public {
        vm.startPrank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, address(0));
        uint256 got = CurveToken(token).balanceOf(alice);
        vm.expectRevert();
        pad.sell(token, got, 0, block.timestamp);
        vm.stopPrank();
    }

    function test_slippageGuard() public {
        vm.prank(alice);
        vm.expectRevert("slippage");
        pad.buy{value: 1 ether}(token, type(uint256).max, block.timestamp, address(0));
    }

    // ── graduation ──────────────────────────────────────────────────────────

    function test_graduatesAtTargetAndRefundsExcess() public {
        vm.deal(whale, 200 ether);
        uint256 before = whale.balance;

        vm.prank(whale);
        pad.buy{value: 50 ether}(token, 0, block.timestamp, address(0));

        (, , , , , , bool graduated) = pad.tokens(token);
        assertTrue(graduated, "should graduate");

        // overpayment must come back, not be silently kept
        uint256 spent = before - whale.balance;
        assertLt(spent, 4 ether, "excess must be refunded");

        assertGt(router.ethReceived(), 0);
        assertEq(router.tokensReceived(), pad.LP_SUPPLY());
    }

    function test_cannotTradeAfterGraduation() public {
        vm.prank(whale);
        pad.buy{value: 50 ether}(token, 0, block.timestamp, address(0));

        vm.prank(alice);
        vm.expectRevert("graduated");
        pad.buy{value: 1 ether}(token, 0, block.timestamp, address(0));
    }

    // ── fees ────────────────────────────────────────────────────────────────

    function test_feeSplitsThreeWays() public {
        vm.prank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, whale); // whale referred alice

        uint256 fee = 0.01 ether;
        assertApproxEqRel(pad.claimable(creator),  fee * 20 / 100, 0.01e18);
        assertApproxEqRel(pad.claimable(whale),    fee * 30 / 100, 0.01e18);
        assertApproxEqRel(pad.claimable(treasury), fee * 50 / 100, 0.01e18);
    }

    function test_referrerIsStickyAndCannotBeOverwritten() public {
        vm.prank(alice);
        pad.buy{value: 0.5 ether}(token, 0, block.timestamp, whale);
        assertEq(pad.referrerOf(alice), whale);

        vm.prank(alice);
        pad.buy{value: 0.5 ether}(token, 0, block.timestamp, bob);
        assertEq(pad.referrerOf(alice), whale, "referrer must not be reassignable");
    }

    function test_unreferredVolumeGoesToTreasury() public {
        vm.prank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, address(0));
        // treasury takes platform 50% + orphaned referrer 30%
        assertApproxEqRel(pad.claimable(treasury), 0.008 ether, 0.01e18);
    }

    function test_claimIsPullNotPush() public {
        vm.prank(alice);
        pad.buy{value: 1 ether}(token, 0, block.timestamp, whale);

        uint256 before = whale.balance;
        vm.prank(whale);
        pad.claim();
        assertGt(whale.balance, before);

        vm.prank(whale);
        vm.expectRevert("nothing to claim");
        pad.claim();
    }

    // ── access symmetry: these are the tests that matter legally ────────────

    function test_creatorHasNoAllocation() public {
        assertEq(CurveToken(token).balanceOf(creator), 0, "creator must start with nothing");
    }

    function test_creatorGetsNoPriceAdvantage() public {
        vm.prank(creator);
        pad.buy{value: 0.5 ether}(token, 0, block.timestamp, address(0));
        uint256 creatorGot = CurveToken(token).balanceOf(creator);

        // replay the identical first buy on a fresh token from a stranger
        vm.prank(creator);
        address token2 = pad.create("T2", "T2", "ipfs://y", address(0));
        vm.roll(block.number + 5);

        vm.prank(alice);
        pad.buy{value: 0.5 ether}(token2, 0, block.timestamp, address(0));
        uint256 aliceGot = CurveToken(token2).balanceOf(alice);

        assertEq(creatorGot, aliceGot, "creator must get identical terms");
    }

    function test_treasuryCannotTouchTrading() public {
        // treasury is a fee destination only. There is no pause, no allowlist,
        // no per-token admin call. If this test ever needs changing, stop.
        vm.prank(treasury);
        pad.proposeTreasury(alice);
        (bool ok, ) = address(pad).call(abi.encodeWithSignature("pause()"));
        assertFalse(ok, "no pause function may exist");
    }

    function test_snipeCapAppliesToCreatorToo() public {
        vm.prank(creator);
        address t = pad.create("T3", "T3", "ipfs://z", address(0));

        vm.prank(creator);
        vm.expectRevert("snipe cap");
        pad.buy{value: 1 ether}(t, 0, block.timestamp, address(0));
    }

    function test_directEthTransferReverts() public {
        vm.prank(alice);
        (bool ok, ) = address(pad).call{value: 1 ether}("");
        assertFalse(ok);
    }
}
