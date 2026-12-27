// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
// Wire-compatible with Chainlink VRF v2.5 subscription coordinator.
interface IVRFCoordinator {
    struct RandomWordsRequest { bytes32 keyHash; uint256 subId; uint16 requestConfirmations; uint32 callbackGasLimit; uint32 numWords; bytes extraArgs; }
    function requestRandomWords(RandomWordsRequest calldata request) external returns (uint256);
}
contract Raffle is Ownable, ReentrancyGuard {
    struct Round { uint64 start; uint64 end; uint256 prize; uint256 totalWeight; uint256 requestId; address winner; bool requested; bool resolved; }
    struct Entry { address user; uint256 cumulative; }
    IVRFCoordinator public immutable coordinator;
    uint256 public immutable subscriptionId;
    bytes32 public immutable keyHash;
    uint32 public immutable callbackGasLimit;
    uint16 public immutable confirmations;
    bool public immutable nativePayment;
    uint256 public roundCount;
    mapping(uint256 => Round) public rounds;
    mapping(uint256 => Entry[]) public entries;
    mapping(uint256 => uint256) public requestRound;
    mapping(address => uint256) public claimable;
    event RoundOpened(uint256 indexed id, uint64 start, uint64 end, uint256 prize);
    event EntriesAdded(uint256 indexed id, address[] users, uint16[] weights);
    event DrawRequested(uint256 indexed id, uint256 requestId);
    event Winner(uint256 indexed id, address indexed winner, uint256 prize);
    event Cancelled(uint256 indexed id);
    constructor(address owner_, address vrf, uint256 subId, bytes32 key, uint32 gasLimit, uint16 conf, bool native_)
        Ownable(owner_) {
        require(vrf.code.length > 0 && subId > 0 && key != bytes32(0) && gasLimit >= 200000 && conf >= 3, "bad VRF config");
        coordinator = IVRFCoordinator(vrf); subscriptionId = subId; keyHash = key;
        callbackGasLimit = gasLimit; confirmations = conf; nativePayment = native_;
    }
    function openRound(uint64 start, uint64 end) external payable onlyOwner returns (uint256 id) {
        require(start >= block.timestamp && end == start + 7 days && msg.value > 0, "invalid round");
        if (roundCount > 0) require(start >= rounds[roundCount].end, "overlap");
        id = ++roundCount;
        rounds[id] = Round(start, end, msg.value, 0, 0, address(0), false, false);
        emit RoundOpened(id, start, end, msg.value);
    }
    /// @notice Snapshot publisher is trusted for eligibility. Sorted batches enforce one capped weight/address.
    function appendEntries(uint256 id, address[] calldata users, uint16[] calldata weights) external onlyOwner {
        Round storage r = rounds[id];
        require(r.end > 0 && block.timestamp >= r.end && !r.requested && !r.resolved, "not snapshot stage");
        require(users.length > 0 && users.length <= 200 && users.length == weights.length, "bad batch");
        Entry[] storage list = entries[id];
        address last = list.length == 0 ? address(0) : list[list.length - 1].user;
        for (uint256 i; i < users.length; i++) {
            require(users[i] > last && weights[i] > 0 && weights[i] <= 50, "invalid entry");
            r.totalWeight += weights[i]; list.push(Entry(users[i], r.totalWeight)); last = users[i];
        }
        emit EntriesAdded(id, users, weights);
    }
    function entryCount(uint256 id) external view returns (uint256) { return entries[id].length; }
    function requestDraw(uint256 id) external onlyOwner nonReentrant {
        Round storage r = rounds[id];
        require(r.end > 0 && block.timestamp >= r.end && !r.requested && !r.resolved && r.totalWeight > 0, "not ready");
        r.requested = true;
        uint256 requestId = coordinator.requestRandomWords(IVRFCoordinator.RandomWordsRequest({
            keyHash: keyHash, subId: subscriptionId, requestConfirmations: confirmations,
            callbackGasLimit: callbackGasLimit, numWords: 1,
            extraArgs: abi.encodeWithSelector(bytes4(keccak256("VRF ExtraArgsV1")), nativePayment)
        }));
        r.requestId = requestId; requestRound[requestId] = id; emit DrawRequested(id, requestId);
    }
    function rawFulfillRandomWords(uint256 requestId, uint256[] calldata words) external {
        require(msg.sender == address(coordinator), "coordinator only");
        uint256 id = requestRound[requestId]; Round storage r = rounds[id];
        if (id == 0 || r.resolved || words.length == 0) return;
        uint256 ticket = words[0] % r.totalWeight;
        Entry[] storage list = entries[id]; uint256 low; uint256 high = list.length;
        while (low < high) { uint256 mid = (low + high) / 2; if (list[mid].cumulative <= ticket) low = mid + 1; else high = mid; }
        r.winner = list[low].user; r.resolved = true; claimable[r.winner] += r.prize;
        emit Winner(id, r.winner, r.prize);
    }
    function cancelEmpty(uint256 id) external onlyOwner {
        Round storage r = rounds[id];
        require(r.end > 0 && block.timestamp >= r.end && r.totalWeight == 0 && !r.requested && !r.resolved, "not empty");
        r.resolved = true; claimable[owner()] += r.prize; emit Cancelled(id);
    }
    function claim() external nonReentrant {
        uint256 amount = claimable[msg.sender]; require(amount > 0, "nothing to claim");
        claimable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: amount}(""); require(ok, "send failed");
    }
}
