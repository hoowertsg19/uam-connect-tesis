const test=require('node:test');const assert=require('node:assert/strict');const http=require('node:http');
const dotenvPath=require.resolve('dotenv');require.cache[dotenvPath]={id:dotenvPath,filename:dotenvPath,loaded:true,exports:{config:()=>({})}};
const prismaPath=require.resolve('../src/config/prisma');require.cache[prismaPath]={id:prismaPath,filename:prismaPath,loaded:true,exports:{}};
async function server(production,origin='https://panel.example.invalid'){process.env.NODE_ENV=production?'production':'test';process.env.JWT_SECRET=require('node:crypto').randomBytes(32).toString('hex');process.env.OTP_SECRET=require('node:crypto').randomBytes(32).toString('hex');process.env.CORS_ORIGIN=origin;process.env.AI_EXTERNAL_ENABLED='false';const entry=require.resolve('../src/index');delete require.cache[entry];const app=require(entry);const s=http.createServer(app);await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;}
async function originHeader(s,origin){const response=await fetch(`http://127.0.0.1:${s.address().port}/api/health`,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'GET'}});return response.headers.get('access-control-allow-origin');}
test('desarrollo permite app3000 y panel3001 sin abrir otros orígenes',async()=>{const s=await server(false);try{for(const origin of ['http://localhost:3000','http://localhost:3001','https://panel.example.invalid'])assert.equal(await originHeader(s,origin),origin);assert.equal(await originHeader(s,'https://ajeno.example.invalid'),null);assert.equal(await originHeader(s,'http://localhost:3999'),null);}finally{await new Promise(r=>s.close(r));}});
test('producción conserva sólo el origen HTTPS configurado',async()=>{const s=await server(true);try{assert.equal(await originHeader(s,'https://panel.example.invalid'),'https://panel.example.invalid');assert.equal(await originHeader(s,'http://localhost:3001'),null);assert.equal(await originHeader(s,'http://localhost:3000'),null);}finally{await new Promise(r=>s.close(r));}});


test('producción rechaza orígenes HTTP mezclados, comodines y URL con credenciales',async()=>{
 for(const origin of ['https://panel.example.invalid,http://localhost:3001','*','https://user:password@panel.example.invalid','https://panel.example.invalid/path']) await assert.rejects(server(true,origin),/orígenes HTTPS explícitos/);
});
