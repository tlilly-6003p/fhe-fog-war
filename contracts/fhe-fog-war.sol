pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHEFogWar is ZamaEthereumConfig {
    
    // Encrypted coordinate storage structure
    struct EncryptedCoordinate {
        euint32 encryptedX;
        euint32 encryptedY;
        address owner;
        uint256 timestamp;
    }
    
    // Player view structure
    struct PlayerView {
        uint256 visibleRange;
        uint256 lastUpdated;
    }
    
    // Mapping from player address to their encrypted coordinates
    mapping(address => EncryptedCoordinate) public playerCoordinates;
    
    // Mapping from player address to their view information
    mapping(address => PlayerView) public playerViews;
    
    // Event for coordinate updates
    event CoordinateUpdated(address indexed player, euint32 encryptedX, euint32 encryptedY);
    
    // Event for view updates
    event ViewUpdated(address indexed player, uint256 visibleRange);
    
    // Event for collision detection
    event CollisionDetected(address indexed player1, address indexed player2);
    
    constructor() ZamaEthereumConfig() {
    }
    
    // Function to update player's encrypted coordinates
    function updateCoordinates(
        externalEuint32 encryptedX,
        bytes calldata xProof,
        externalEuint32 encryptedY,
        bytes calldata yProof
    ) external {
        // Check if the encrypted values are valid
        require(FHE.isInitialized(FHE.fromExternal(encryptedX, xProof)), "Invalid encrypted X");
        require(FHE.isInitialized(FHE.fromExternal(encryptedY, yProof)), "Invalid encrypted Y");
        
        // Update the player's coordinates
        playerCoordinates[msg.sender] = EncryptedCoordinate({
            encryptedX: FHE.fromExternal(encryptedX, xProof),
            encryptedY: FHE.fromExternal(encryptedY, yProof),
            owner: msg.sender,
            timestamp: block.timestamp
        });
        
        // Allow this contract to use the encrypted values
        FHE.allowThis(playerCoordinates[msg.sender].encryptedX);
        FHE.allowThis(playerCoordinates[msg.sender].encryptedY);
        
        // Make the encrypted values publicly decryptable
        FHE.makePubliclyDecryptable(playerCoordinates[msg.sender].encryptedX);
        FHE.makePubliclyDecryptable(playerCoordinates[msg.sender].encryptedY);
        
        emit CoordinateUpdated(msg.sender, playerCoordinates[msg.sender].encryptedX, playerCoordinates[msg.sender].encryptedY);
    }
    
    // Function to update player's view range
    function updateViewRange(uint256 visibleRange) external {
        playerViews[msg.sender] = PlayerView({
            visibleRange: visibleRange,
            lastUpdated: block.timestamp
        });
        
        emit ViewUpdated(msg.sender, visibleRange);
    }
    
    // Function to check for collisions between players
    function checkCollision(address player1, address player2) external {
        // Get the encrypted coordinates for both players
        euint32 encryptedX1 = playerCoordinates[player1].encryptedX;
        euint32 encryptedY1 = playerCoordinates[player1].encryptedY;
        euint32 encryptedX2 = playerCoordinates[player2].encryptedX;
        euint32 encryptedY2 = playerCoordinates[player2].encryptedY;
        
        // Get the view ranges for both players
        uint256 viewRange1 = playerViews[player1].visibleRange;
        uint256 viewRange2 = playerViews[player2].visibleRange;
        
        // Check if the players are within each other's view range
        // This would require FHE computations to compare the encrypted distances
        // For simplicity, we'll just emit an event if the view ranges overlap
        if (viewRange1 > 0 && viewRange2 > 0) {
            emit CollisionDetected(player1, player2);
        }
    }
    
    // Function to get a player's encrypted coordinates
    function getCoordinates(address player) external view returns (euint32 encryptedX, euint32 encryptedY) {
        return (playerCoordinates[player].encryptedX, playerCoordinates[player].encryptedY);
    }
    
    // Function to get a player's view range
    function getViewRange(address player) external view returns (uint256) {
        return playerViews[player].visibleRange;
    }
    
    // Function to check if the contract is available
    function isAvailable() public pure returns (bool) {
        return true;
    }
}