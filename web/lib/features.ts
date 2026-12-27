import {zeroAddress} from 'viem';
export const VAULT=(process.env.NEXT_PUBLIC_VAULT||zeroAddress) as `0x${string}`;
export const RAFFLE=(process.env.NEXT_PUBLIC_RAFFLE||zeroAddress) as `0x${string}`;
export const PREDICTIONS=(process.env.NEXT_PUBLIC_PREDICTIONS||zeroAddress) as `0x${string}`;
