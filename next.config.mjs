// מזהה הגרסה: כשהאתר מתעדכן, חלון פתוח יודע שיש גרסה חדשה ומציע לרענן
import {execSync} from 'node:child_process';
let BUILD=process.env.VERCEL_GIT_COMMIT_SHA||'';
if(!BUILD){try{BUILD=execSync('git rev-parse HEAD').toString().trim();}catch(e){BUILD='dev';}}
export default {reactStrictMode:true,env:{NEXT_PUBLIC_BUILD:BUILD}};
