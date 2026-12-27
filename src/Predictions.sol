// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
interface IPredictionPad {
    function graduatedAt(address) external view returns (uint256);
    function graduatedBlock(address) external view returns (uint256);
    function isToken(address) external view returns (bool);
}
/// @notice Owner opens matches; result is derived from immutable launchpad graduation timestamps.
contract Predictions is Ownable, ReentrancyGuard {
    struct Match { address a; address b; uint64 closesAt; uint64 expiresAt; bool staked; uint8 result; uint256 prize; uint256 totalA; uint256 totalB; uint256 payoutPool; uint256 claimedUnits; uint256 paid; }
    struct Pick { uint8 side; uint256 units; bool claimed; }
    IPredictionPad public immutable pad;
    address public immutable treasury;
    uint16 public immutable feeBps;
    uint256 public matchCount;
    mapping(uint256 => Match) public matches;
    mapping(uint256 => mapping(address => Pick)) public picks;
    mapping(address => uint256) public claimable;
    event MatchOpened(uint256 indexed id, address a, address b, uint64 closesAt, uint64 expiresAt, bool staked, uint256 prize);
    event Picked(uint256 indexed id, address indexed user, uint8 side, uint256 units);
    event Settled(uint256 indexed id, uint8 result, uint256 payoutPool);
    event Claimed(uint256 indexed id, address indexed user, uint256 amount);
    constructor(address owner_, address launchpad, address treasury_, uint16 fee) Ownable(owner_) {
        require(launchpad != address(0) && treasury_ != address(0) && fee <= 1000, "invalid config");
        pad = IPredictionPad(launchpad); treasury = treasury_; feeBps = fee;
    }
    function openMatch(address a, address b, uint64 close, uint64 expiry, bool staked) external payable onlyOwner returns (uint256 id) {
        require(a != b && pad.isToken(a) && pad.isToken(b), "invalid tokens");
        require(pad.graduatedAt(a) == 0 && pad.graduatedAt(b) == 0, "already graduated");
        require(close > block.timestamp && expiry > close && expiry <= close + 30 days, "bad deadlines");
        require(!staked || msg.value == 0, "stake match has no sponsor");
        id = ++matchCount;
        matches[id] = Match(a,b,close,expiry,staked,0,msg.value,0,0,0,0,0);
        emit MatchOpened(id,a,b,close,expiry,staked,msg.value);
    }
    function predict(uint256 id, uint8 side) external payable {
        Match storage m = matches[id];
        require(m.closesAt > block.timestamp && m.result == 0, "closed");
        require(pad.graduatedAt(m.a) == 0 && pad.graduatedAt(m.b) == 0, "outcome known");
        require(side == 1 || side == 2, "bad side");
        require(picks[id][msg.sender].side == 0, "already picked");
        uint256 units = m.staked ? msg.value : 1;
        require(m.staked ? msg.value > 0 : msg.value == 0, "invalid stake");
        picks[id][msg.sender] = Pick(side, units, false);
        if (side == 1) m.totalA += units; else m.totalB += units;
        emit Picked(id,msg.sender,side,units);
    }
    /// @notice result 1=A, 2=B, 3=void (tie, no graduation by expiry, or no winning picks).
    function settle(uint256 id) external {
        Match storage m = matches[id]; require(m.closesAt > 0 && block.timestamp >= m.closesAt && m.result == 0, "not settleable");
        require(block.number > pad.graduatedBlock(m.a) && block.number > pad.graduatedBlock(m.b), "wait one block");
        uint256 a = pad.graduatedAt(m.a); uint256 b = pad.graduatedAt(m.b);
        if (a > m.expiresAt) a = 0; if (b > m.expiresAt) b = 0;
        require(a != 0 || b != 0 || block.timestamp >= m.expiresAt, "await outcome");
        uint8 result = a == b ? 3 : (a != 0 && (b == 0 || a < b) ? 1 : 2);
        uint256 winUnits = result == 1 ? m.totalA : result == 2 ? m.totalB : 0;
        if (winUnits == 0) result = 3;
        m.result = result;
        if (result == 3) { if (!m.staked) claimable[treasury] += m.prize; }
        else if (m.staked) {
            uint256 losing = result == 1 ? m.totalB : m.totalA;
            uint256 fee = losing * feeBps / 10000;
            m.payoutPool = m.totalA + m.totalB - fee; claimable[treasury] += fee;
        } else m.payoutPool = m.prize;
        emit Settled(id,result,m.payoutPool);
    }
    function claimMatch(uint256 id) external nonReentrant {
        Match storage m = matches[id]; Pick storage p = picks[id][msg.sender];
        require(m.result > 0 && p.side != 0 && !p.claimed, "not claimable");
        p.claimed = true;
        uint256 amount;
        if (m.result == 3) amount = m.staked ? p.units : 0;
        else if (m.result == p.side) {
            uint256 winning = m.result == 1 ? m.totalA : m.totalB;
            m.claimedUnits += p.units;
            amount = m.claimedUnits == winning ? m.payoutPool - m.paid : m.payoutPool * p.units / winning;
            m.paid += amount;
        }
        if (amount > 0) _send(msg.sender,amount);
        emit Claimed(id,msg.sender,amount);
    }
    function claimFees() external nonReentrant {
        uint256 amount = claimable[msg.sender]; require(amount > 0, "nothing to claim");
        claimable[msg.sender] = 0; _send(msg.sender,amount);
    }
    function _send(address to,uint256 amount) private { (bool ok,) = payable(to).call{value:amount}(""); require(ok,"send failed"); }
}
