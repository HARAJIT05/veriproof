// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title MediaRegistry
 * @dev Stores cryptographic proofs and provenance metadata of captured media to prevent AI deepfakes.
 */
contract MediaRegistry {

    struct MediaRecord {
        address creator;
        string ipfsCID;
        uint256 timestamp;
        string locationData;
        bool exists;
    }

    // Mapping from SHA-256 file Hash => MediaRecord
    mapping(string => MediaRecord) private _records;

    // Events
    event MediaRegistered(
        string indexed fileHashKey,
        string fileHash,
        address indexed creator,
        string ipfsCID,
        uint256 timestamp,
        string locationData
    );

    /**
     * @notice Registers a new media proof on-chain
     * @param fileHash SHA-256 hash of the original media
     * @param ipfsCID Content Identifier of media stored on IPFS
     * @param locationData Geolocation metadata (latitude, longitude, accuracy)
     */
    function registerMedia(
        string memory fileHash,
        string memory ipfsCID,
        string memory locationData
    ) external {
        require(bytes(fileHash).length > 0, "File hash cannot be empty");
        require(bytes(ipfsCID).length > 0, "IPFS CID cannot be empty");
        require(!_records[fileHash].exists, "Media hash already registered on-chain");

        MediaRecord memory newRecord = MediaRecord({
            creator: msg.sender,
            ipfsCID: ipfsCID,
            timestamp: block.timestamp,
            locationData: locationData,
            exists: true
        });

        _records[fileHash] = newRecord;

        emit MediaRegistered(
            fileHash,
            fileHash,
            msg.sender,
            ipfsCID,
            block.timestamp,
            locationData
        );
    }

    /**
     * @notice Fetches media verification record by SHA-256 file hash
     * @param fileHash SHA-256 hash of media file
     */
    function getMedia(string memory fileHash)
        external
        view
        returns (
            address creator,
            string memory ipfsCID,
            uint256 timestamp,
            string memory locationData,
            bool exists
        )
    {
        MediaRecord memory record = _records[fileHash];
        return (
            record.creator,
            record.ipfsCID,
            record.timestamp,
            record.locationData,
            record.exists
        );
    }

    /**
     * @notice Checks whether a media hash is registered on-chain
     * @param fileHash SHA-256 hash of media file
     */
    function isRegistered(string memory fileHash) external view returns (bool) {
        return _records[fileHash].exists;
    }
}
