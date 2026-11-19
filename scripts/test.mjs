// Keep Vitest's cache in the writable checkout on restricted Windows desktops.
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const temp=resolve('.local/temp');mkdirSync(temp,{recursive:true});
const result=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run',...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,TEMP:temp,TMP:temp}});process.exit(result.status??1);
