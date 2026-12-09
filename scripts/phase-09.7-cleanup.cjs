const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
if (JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).name !== "ctedu") throw Error("Not CTEdu root");
for (const f of ["client/src/features/children/ServiceConfiguration.tsx", "client/src/features/children/service-configuration.css", "client/src/features/administration/assignment-rebuild.css", "functions/src/serviceConfiguration.ts", "functions/src/attendanceV2.ts", "functions/lib/serviceConfiguration.js", "functions/lib/attendanceV2.js"]) { fs.rmSync(path.join(root,f),{force:true}); console.log("Removed if present:",f); }
