// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {Launchpad} from "../src/Launchpad.sol";
import {GraduationRouter} from "../src/GraduationRouter.sol";
import {LaunchpadLens} from "../src/LaunchpadLens.sol";

/**
 * Deploy order is circular: the Launchpad needs the router's address, and the
 * router only accepts calls from the Launchpad. Resolved by predicting the
 * Launchpad's address from the deployer nonce before deploying the router.
 *
 * The Uniswap addresses are NOT hardcoded. They differ per chain, they have
 * changed before, and a wrong one here sends every graduation's ETH somewhere
 * you can't get it back from. Read them from env and verify each against the
 * chain's block explorer before a mainnet run.
 *
 *   forge script script/Deploy.s.sol --rpc-url $RPC --broadcast --verify
 */
contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address treasury = vm.envAddress("TREASURY");
        address factory = vm.envAddress("UNISWAP_V3_FACTORY");
        address positionManager = vm.envAddress("UNISWAP_V3_POSITION_MANAGER");
        address weth = vm.envAddress("WETH");

        address deployer = vm.addr(pk);

        vm.startBroadcast(pk);

        // Router is deployed first, so the Launchpad address it trusts must be
        // computed ahead of time. nonce+1 is the Launchpad: nonce is the router.
        uint64 nonce = vm.getNonce(deployer);
        address predictedLaunchpad = vm.computeCreateAddress(deployer, nonce + 1);

        GraduationRouter router = new GraduationRouter(
            predictedLaunchpad, factory, positionManager, weth
        );

        Launchpad pad = new Launchpad(treasury, address(router));
        require(address(pad) == predictedLaunchpad, "address prediction failed");

        LaunchpadLens lens = new LaunchpadLens(address(pad));

        vm.stopBroadcast();

        console2.log("Launchpad       ", address(pad));
        console2.log("GraduationRouter", address(router));
        console2.log("Lens            ", address(lens));
        console2.log("");
        console2.log("Put these in web/.env.local:");
        console2.log("  NEXT_PUBLIC_LAUNCHPAD=", address(pad));
        console2.log("  NEXT_PUBLIC_LENS=", address(lens));
    }
}
