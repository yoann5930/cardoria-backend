
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import OpenAI from "openai";
import nodemailer from "nodemailer";
dotenv.config();
const app=express();
app.use(cors({origin:"*"}));
app.use(express.json({limit:"40mb"}));
const DATA_DIR=path.join(process.cwd(),"data");
const EST_FILE=path.join(DATA_DIR,"estimations.json");
if(!fs.existsSync(DATA_DIR))fs.mkdirSync(DATA_DIR);
if(!fs.existsSync(EST_FILE))fs.writeFileSync(EST_FILE,"[]","utf8");
function readEstimations(){try{return JSON.parse(fs.readFileSync(EST_FILE,"utf8"))}catch{return[]}}
function writeEstimations(list){fs.writeFileSync(EST_FILE,JSON.stringify(list,null,2),"utf8")}
function makeId(){return"EST-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+Math.floor(1000+Math.random()*9000)}
function buildPrompt(data){return `Tu es l'assistant privé de Cardoria pour analyser des cartes TCG.
Réponds en français. Ne certifie jamais officiellement une carte. Analyse uniquement ce qui est visible.
Client : ${data.customerName||"Non renseigné"} / ${data.customerEmail||"Non renseigné"}
Jeu : ${data.cardGame||"Non renseigné"}
Carte : ${data.cardName||"Non renseigné"}
Notes : ${data.cardNotes||"Aucune note"}
Donne : identification probable, état visible estimé, défauts visibles, points à vérifier, photos supplémentaires à demander, valeur indicative prudente, recommandation Cardoria, message court client.`}
async function sendEmail(subject,text){if(!process.env.SMTP_HOST||!process.env.MAIL_TO)return;const transporter=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==="true",auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}:undefined});await transporter.sendMail({from:process.env.MAIL_FROM||process.env.SMTP_USER,to:process.env.MAIL_TO,subject,text})}
app.get("/",(req,res)=>res.send("Backend Cardoria V4 opérationnel."));
app.get("/api/health",(req,res)=>res.json({ok:true,message:"API Cardoria V4 OK"}));
app.get("/api/estimation-carte",(req,res)=>res.json({ok:true,message:"Route estimation active. Utiliser POST depuis le formulaire Cardoria."}));
app.post("/api/estimation-carte",async(req,res)=>{try{if(!process.env.OPENAI_API_KEY)return res.status(500).json({ok:false,error:"OPENAI_API_KEY manquante sur Render."});const data=req.body||{};const openai=new OpenAI({apiKey:process.env.OPENAI_API_KEY});const content=[{type:"input_text",text:buildPrompt(data)}];for(const img of(data.imagesBase64||[]).slice(0,6)){if(typeof img==="string"&&img.startsWith("data:image"))content.push({type:"input_image",image_url:img})}const response=await openai.responses.create({model:process.env.OPENAI_MODEL||"gpt-4.1-mini",input:[{role:"user",content}]});const result=response.output_text||"Analyse non disponible.";const request={id:makeId(),createdAt:new Date().toISOString(),status:"Analyse effectuée",customerName:data.customerName||"",customerEmail:data.customerEmail||"",cardName:data.cardName||"",cardGame:data.cardGame||"",cardNotes:data.cardNotes||"",photosCount:(data.imagesBase64||[]).length,result};const list=readEstimations();list.unshift(request);writeEstimations(list);await sendEmail(`Cardoria - Nouvelle estimation ${request.id}`,`${request.customerName}\n${request.customerEmail}\n${request.cardGame} - ${request.cardName}\n\n${result}`);res.json({ok:true,id:request.id,result})}catch(error){console.error(error);res.status(500).json({ok:false,error:"Erreur pendant l'analyse Cardoria.",details:String(error?.message||error)})}});
app.get("/api/admin/estimations",(req,res)=>{const code=req.headers["x-cardoria-admin-code"];if(process.env.ADMIN_CODE&&code!==process.env.ADMIN_CODE)return res.status(401).json({ok:false,error:"Accès refusé"});res.json({ok:true,requests:readEstimations()})});
const port=process.env.PORT||10000;
app.listen(port,()=>console.log("Cardoria backend V4 lancé sur le port "+port));
