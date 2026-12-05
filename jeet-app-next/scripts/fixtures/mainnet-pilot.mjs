// Disposable identities and explicitly synthetic account/RPC data. Never wallet acceptance.
import { mainnetReleaseIdentityBytes } from '../../src/lib/mainnet-release-identity.ts';
import { createHash } from 'node:crypto';
import { address, generateKeyPairSigner, getProgramDerivedAddress, getAddressEncoder } from '@solana/kit';
export async function pilotFixture() {
 const [programKey, owner, upgrade] = await Promise.all([generateKeyPairSigner(),generateKeyPairSigner(),generateKeyPairSigner()]);
 const program=programKey.address,loader=address('BPFLoaderUpgradeab1e11111111111111111111111'),encode=getAddressEncoder();
 const [programData]=await getProgramDerivedAddress({programAddress:loader,seeds:[encode.encode(program)]});
 const [control,bump]=await getProgramDerivedAddress({programAddress:program,seeds:['release-control']});
 const binary=Buffer.alloc(160,12);Buffer.from('7f454c46','hex').copy(binary);binary.set(mainnetReleaseIdentityBytes(program,owner.address),8);
 const hash=createHash('sha256').update(binary).digest('hex');
 const p=Buffer.alloc(36);p.writeUInt32LE(2);p.set(encode.encode(programData),4);
 const d=Buffer.alloc(45+binary.length+8);d.writeUInt32LE(3);d.writeBigUInt64LE(1n,4);d[12]=1;d.set(encode.encode(upgrade.address),13);d.set(binary,45);
 const g=Buffer.concat([Buffer.from('JEETCTL1'),Buffer.from([bump,1])]);
 const account=(owner,executable,data)=>({owner,executable,data:[data.toString('base64'),'base64'],lamports:10000000n});
 const values=[account(loader,true,p),account(loader,false,d),account(program,false,g)];
 const profile={program,containmentAuthority:owner.address,upgradeAuthority:upgrade.address,executableSha256:hash,executableBytes:binary.length,maximumDebitLamports:1000000n};
 const env={NEXT_PUBLIC_JEET_WALLET_NETWORK:'mainnet',NEXT_PUBLIC_JEET_MAINNET_MODE:'pilot',NEXT_PUBLIC_JEET_MAINNET_PROGRAM_ID:program,
 NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY:owner.address,NEXT_PUBLIC_JEET_MAINNET_UPGRADE_AUTHORITY:upgrade.address,
 NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_SHA256:hash,NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_BYTES:String(binary.length),NEXT_PUBLIC_JEET_MAINNET_MAX_DEBIT_LAMPORTS:'1000000',
 NEXT_PUBLIC_JEET_PUBLIC_BETA:'0',JEET_MAINNET_PILOT:'1',JEET_MAINNET_PROGRAM_ID:program,JEET_SHARED_MAINNET_PROGRAM_ID:program,
 JEET_MAINNET_RELEASE_COMMIT:'a'.repeat(40),JEET_MAINNET_ACCEPTANCE_SHA256:'b'.repeat(64),JEET_METADATA_STORAGE:'pinata',PINATA_JWT:'synthetic.fixture.only',
 JEET_SHARED_BACKEND_URL:'https://isolated-mainnet-worker.example',JEET_SHARED_BACKEND_TOKEN:'nonsecret-fixture-backend-token-12345678',
 JEET_MAINNET_PILOT_ORIGIN:'https://candidate.example',JEET_MAINNET_READ_RPC:'https://approved-mainnet-rpc.example',
 JEET_MAINNET_READ_PREVIEW:'',JEET_DEVNET_WALLET:'',JEET_LOCAL_WALLET:'',VERCEL:'1',VERCEL_ENV:'preview',VERCEL_URL:'candidate.example',VERCEL_PROJECT_ID:'prj_vGtdBgWX5aCwfKN3FUK9xzBja6x8'};
 const rpc={getMultipleAccounts(keys,options){if(keys.join(',')!==[program,programData,control].join(',')||options.commitment!=='finalized')throw Error('Wrong fixture snapshot request');return{send:async()=>({context:{slot:2n},value:values})};}};
 return{program,owner,upgrade,loader,programData,control,binary,p,d,g,values,profile,env,rpc};
}
