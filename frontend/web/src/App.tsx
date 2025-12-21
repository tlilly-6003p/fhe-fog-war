import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface GameData {
  id: string;
  name: string;
  x: number;
  y: number;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified?: boolean;
  decryptedValue?: number;
  encryptedValueHandle?: string;
}

interface StatsData {
  totalGames: number;
  verifiedGames: number;
  avgPosition: number;
  recentGames: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [games, setGames] = useState<GameData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingGame, setCreatingGame] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newGameData, setNewGameData] = useState({ name: "", x: "", y: "" });
  const [selectedGame, setSelectedGame] = useState<GameData | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterVerified, setFilterVerified] = useState(false);
  const [stats, setStats] = useState<StatsData>({ totalGames: 0, verifiedGames: 0, avgPosition: 0, recentGames: 0 });
  const [showFlowChart, setShowFlowChart] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);

  const { initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevm = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevm();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const contract = await getContractReadOnly();
        if (!contract) {
          setGames([]);
          return;
        }
        
        const businessIds = await contract.getAllBusinessIds();
        const gamesList: GameData[] = [];
        
        for (const businessId of businessIds) {
          try {
            const businessData = await contract.getBusinessData(businessId);
            gamesList.push({
              id: businessId,
              name: businessData.name,
              x: Number(businessData.publicValue1) || 0,
              y: Number(businessData.publicValue2) || 0,
              timestamp: Number(businessData.timestamp),
              creator: businessData.creator,
              publicValue1: Number(businessData.publicValue1) || 0,
              publicValue2: Number(businessData.publicValue2) || 0,
              isVerified: businessData.isVerified,
              decryptedValue: Number(businessData.decryptedValue) || 0
            });
          } catch (e) {
            console.error('Error loading game data:', e);
          }
        }
        
        setGames(gamesList);
        calculateStats(gamesList);
      } catch (e) {
        console.error('Failed to load data:', e);
        setGames([]);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isConnected]);

  const calculateStats = (gamesList: GameData[]) => {
    const totalGames = gamesList.length;
    const verifiedGames = gamesList.filter(g => g.isVerified).length;
    const avgPosition = gamesList.length > 0 
      ? gamesList.reduce((sum, g) => sum + g.x + g.y, 0) / (gamesList.length * 2)
      : 0;
    const recentGames = gamesList.filter(g => 
      Date.now()/1000 - g.timestamp < 60 * 60 * 24
    ).length;
    
    setStats({ totalGames, verifiedGames, avgPosition, recentGames });
  };

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setGames([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const gamesList: GameData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          gamesList.push({
            id: businessId,
            name: businessData.name,
            x: Number(businessData.publicValue1) || 0,
            y: Number(businessData.publicValue2) || 0,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading game data:', e);
        }
      }
      
      setGames(gamesList);
      calculateStats(gamesList);
    } catch (e) {
      console.error('Failed to load data:', e);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createGame = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingGame(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating game..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const xValue = parseInt(newGameData.x) || 0;
      const yValue = parseInt(newGameData.y) || 0;
      const businessId = `game-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, xValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newGameData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        xValue,
        yValue,
        "FHE Game Data"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Confirming..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Game created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewGameData({ name: "", x: "", y: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingGame(false); 
    }
  };

  const handleDecryptClick = async (gameId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    return await decryptData(gameId);
  };

  const decryptData = async (gameId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(gameId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(gameId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(gameId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Decryption verified!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const handleIsAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const result = await contract.isAvailable();
      if (result) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract available" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
      }
    } catch (e) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const filteredGames = games.filter(game => {
    const matchesSearch = game.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         game.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = !filterVerified || game.isVerified;
    return matchesSearch && matchesFilter;
  });

  if (loading) return (
    <div className="loading-screen">
      <div className="spinner"></div>
      <p>Loading FHE Games...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-section">
          <h1>FHE FOG WAR</h1>
          <p>Private Game Fog-of-War</p>
        </div>
        
        <div className="header-controls">
          <button 
            onClick={handleIsAvailable} 
            className="action-btn neon-btn"
          >
            Check Contract
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`action-btn neon-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
          >
            + New Game
          </button>
          <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
        </div>
      </header>
      
      <div className="dashboard-container">
        <div className="stats-panel">
          <div className="stat-card metal-card">
            <h3>Total Games</h3>
            <div className="stat-value">{stats.totalGames}</div>
            <div className="stat-trend">+{stats.recentGames} today</div>
          </div>
          
          <div className="stat-card metal-card">
            <h3>Verified</h3>
            <div className="stat-value">{stats.verifiedGames}/{stats.totalGames}</div>
            <div className="stat-trend">FHE Verified</div>
          </div>
          
          <div className="stat-card metal-card">
            <h3>Avg Position</h3>
            <div className="stat-value">{stats.avgPosition.toFixed(1)}</div>
            <div className="stat-trend">X,Y Average</div>
          </div>
        </div>
        
        <div className="main-content">
          <div className="content-header">
            <h2>Game Sessions</h2>
            <div className="controls">
              <div className="search-box">
                <input 
                  type="text" 
                  placeholder="Search games..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <button className="search-btn">🔍</button>
              </div>
              <button 
                className={`filter-btn ${filterVerified ? 'active' : ''}`}
                onClick={() => setFilterVerified(!filterVerified)}
              >
                {filterVerified ? 'Show All' : 'Verified Only'}
              </button>
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "..." : "↻"}
              </button>
            </div>
          </div>
          
          <div className="games-list">
            {filteredGames.length === 0 ? (
              <div className="empty-state">
                <p>No games found</p>
                <button 
                  className="action-btn neon-btn"
                  onClick={handleCreateClick}
                >
                  Create First Game
                </button>
              </div>
            ) : filteredGames.map((game) => (
              <div 
                className={`game-card metal-card ${selectedGame?.id === game.id ? "selected" : ""} ${game.isVerified ? "verified" : ""}`} 
                key={game.id}
                onClick={() => setSelectedGame(game)}
              >
                <div className="game-header">
                  <h3>{game.name}</h3>
                  <span className={`status-badge ${game.isVerified ? "verified" : "pending"}`}>
                    {game.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                  </span>
                </div>
                <div className="game-info">
                  <div>Position: ({game.x}, {game.y})</div>
                  <div>Created: {new Date(game.timestamp * 1000).toLocaleDateString()}</div>
                </div>
                <div className="game-creator">
                  Creator: {game.creator.substring(0, 6)}...{game.creator.substring(38)}
                </div>
                {game.isVerified && game.decryptedValue && (
                  <div className="game-decrypted">
                    Decrypted X: {game.decryptedValue}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        
        <div className="sidebar">
          <div className="flow-chart metal-card">
            <h3>FHE Flow</h3>
            <button 
              className="toggle-btn"
              onClick={() => setShowFlowChart(!showFlowChart)}
            >
              {showFlowChart ? 'Hide' : 'Show'} Flow
            </button>
            
            {showFlowChart && (
              <div className="flow-steps">
                <div className="flow-step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Encrypt</h4>
                    <p>Encrypt coordinates with FHE</p>
                  </div>
                </div>
                <div className="flow-arrow">↓</div>
                <div className="flow-step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Store</h4>
                    <p>Store encrypted data on-chain</p>
                  </div>
                </div>
                <div className="flow-arrow">↓</div>
                <div className="flow-step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Decrypt</h4>
                    <p>Offline decryption with SDK</p>
                  </div>
                </div>
                <div className="flow-arrow">↓</div>
                <div className="flow-step">
                  <div className="step-number">4</div>
                  <div className="step-content">
                    <h4>Verify</h4>
                    <p>Verify on-chain with proof</p>
                  </div>
                </div>
              </div>
            )}
          </div>
          
          <div className="info-panel metal-card">
            <h3>Real-time Data</h3>
            <div className="data-item">
              <span>Connected Wallets:</span>
              <strong>{isConnected ? "1" : "0"}</strong>
            </div>
            <div className="data-item">
              <span>FHEVM Status:</span>
              <strong className={isInitialized ? "online" : "offline"}>
                {isInitialized ? "Online" : "Offline"}
              </strong>
            </div>
            <div className="data-item">
              <span>Recent Actions:</span>
              <strong>{stats.recentGames}</strong>
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal metal-card">
            <div className="modal-header">
              <h2>New Game Session</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-btn">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE Encryption</strong>
                <p>X coordinate encrypted with FHE (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Game Name *</label>
                <input 
                  type="text" 
                  value={newGameData.name} 
                  onChange={(e) => setNewGameData({...newGameData, name: e.target.value})} 
                  placeholder="Enter game name..." 
                />
              </div>
              
              <div className="form-group">
                <label>X Coordinate (FHE Encrypted) *</label>
                <input 
                  type="number" 
                  value={newGameData.x} 
                  onChange={(e) => setNewGameData({...newGameData, x: e.target.value})} 
                  placeholder="Enter X coordinate..." 
                  step="1"
                  min="0"
                />
                <div className="data-label">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Y Coordinate (Public) *</label>
                <input 
                  type="number" 
                  value={newGameData.y} 
                  onChange={(e) => setNewGameData({...newGameData, y: e.target.value})} 
                  placeholder="Enter Y coordinate..." 
                  step="1"
                  min="0"
                />
                <div className="data-label">Public Data</div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createGame} 
                disabled={creatingGame || isEncrypting || !newGameData.name || !newGameData.x || !newGameData.y} 
                className="submit-btn neon-btn"
              >
                {creatingGame || isEncrypting ? "Encrypting..." : "Create Game"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedGame && (
        <div className="modal-overlay">
          <div className="detail-modal metal-card">
            <div className="modal-header">
              <h2>Game Details</h2>
              <button onClick={() => setSelectedGame(null)} className="close-btn">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="game-details">
                <div className="detail-item">
                  <span>Game ID:</span>
                  <strong>{selectedGame.id}</strong>
                </div>
                <div className="detail-item">
                  <span>Name:</span>
                  <strong>{selectedGame.name}</strong>
                </div>
                <div className="detail-item">
                  <span>Creator:</span>
                  <strong>{selectedGame.creator.substring(0, 6)}...{selectedGame.creator.substring(38)}</strong>
                </div>
                <div className="detail-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedGame.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="detail-item">
                  <span>Public Y Coordinate:</span>
                  <strong>{selectedGame.y}</strong>
                </div>
              </div>
              
              <div className="encrypted-section">
                <h3>Encrypted X Coordinate</h3>
                <div className="encrypted-data">
                  {selectedGame.isVerified && selectedGame.decryptedValue ? 
                    <div className="decrypted-value">
                      <span>Decrypted Value:</span>
                      <strong>{selectedGame.decryptedValue}</strong>
                      <span className="verified-badge">On-chain Verified</span>
                    </div> : 
                    <div className="encrypted-value">
                      <span>Status:</span>
                      <strong>🔒 FHE Encrypted</strong>
                    </div>
                  }
                </div>
                
                {!selectedGame.isVerified && isConnected && isInitialized && (
                  <button 
                    className="decrypt-btn neon-btn"
                    onClick={() => handleDecryptClick(selectedGame.id)}
                    disabled={fheIsDecrypting}
                  >
                    {fheIsDecrypting ? "Decrypting..." : "Verify Decryption"}
                  </button>
                )}
                
                {!isConnected && (
                  <div className="connect-notice">
                    Connect wallet to decrypt
                  </div>
                )}
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedGame(null)} className="cancel-btn">Close</button>
              {selectedGame.isVerified && (
                <div className="verified-status">
                  ✅ On-chain Verified
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-toast">
          <div className={`toast-content ${transactionStatus.status}`}>
            <div className="toast-icon">
              {transactionStatus.status === "pending" && <div className="spinner"></div>}
              {transactionStatus.status === "success" && "✓"}
              {transactionStatus.status === "error" && "✗"}
            </div>
            <div className="toast-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;