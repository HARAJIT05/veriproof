const hre = require("hardhat");

async function main() {
  console.log("Deploying MediaRegistry smart contract...");

  const MediaRegistry = await hre.ethers.getContractFactory("MediaRegistry");
  const mediaRegistry = await MediaRegistry.deploy();

  await mediaRegistry.waitForDeployment();

  const contractAddress = await mediaRegistry.getAddress();
  console.log(`MediaRegistry deployed to address: ${contractAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
