'use strict';
const bcrypt=require('bcryptjs');const {validPassword}=require('../src/services/securityChallengeService');
async function bootstrapAdmin(db,{email,password,firstName='Coordinación',lastName='UAM'}={}){
 if(typeof email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!validPassword(password)||password.length<12)throw new Error('Configura un correo válido y contraseña inicial fuerte de al menos12caracteres.');
 const normalized=email.trim().toLowerCase();const existing=await db.user.findUnique({where:{email:normalized}});
 if(existing){if(existing.role!=='ADMIN')throw new Error('La cuenta ya existe con otro rol; no se elevan permisos mediante bootstrap.');return {created:false};}
 const passwordHash=await bcrypt.hash(password,12);
 await db.$transaction(async tx=>{const user=await tx.user.create({data:{email:normalized,passwordHash,role:'ADMIN',mustChangePassword:true,approvalStatus:'APPROVED',adminProfile:{create:{firstName,lastName}}}});await tx.activityLog.create({data:{userId:user.id,actionType:'Cuenta administrativa inicial creada; cambio de contraseña obligatorio',entityName:'User'}});});return{created:true};
}
async function main(){
 if(!process.env.BOOTSTRAP_DATABASE_URL)throw new Error('Se requiere BOOTSTRAP_DATABASE_URL explícita. No se carga .env.');
 process.env.DATABASE_URL=process.env.BOOTSTRAP_DATABASE_URL;const db=require('../src/config/prisma');
 try{const result=await bootstrapAdmin(db,{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_INITIAL_PASSWORD,firstName:process.env.ADMIN_FIRST_NAME||'Coordinación',lastName:process.env.ADMIN_LAST_NAME||'UAM'});console.log(result.created?'Administrador creado. Cambia la contraseña al ingresar.':'El administrador ya existe; no se modificó.');}finally{await db.$disconnect();}
}
if(require.main===module)main().catch(()=>{console.error('No se creó el administrador. Revisa los parámetros explícitos, la contraseña y la conexión.');process.exitCode=1;});
module.exports={bootstrapAdmin};
