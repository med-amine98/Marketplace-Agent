const path = require("path");
const express = require("express");
const { publicCatalog, findTeam } = require("/home/claude/mp3/marketplace/backend/agents.js");
const app = express();
app.get("/api/teams", (req,res)=>res.json(publicCatalog()));
app.get("/api/teams/:code", (req,res)=>{
  const team = findTeam(req.params.code);
  if(!team) return res.status(404).json({error:"not found"});
  const { prompt, agents, ...pub } = team;
  res.json({...pub, agents: agents.map(a=>({code:a.code,name:a.name,role:a.role}))});
});
const FRONTEND_DIR = "/home/claude/mp3/marketplace/frontend";
app.use(express.static(FRONTEND_DIR));
app.listen(3050, ()=>console.log("mini server up"));
