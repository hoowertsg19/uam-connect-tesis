'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
test('IA externa apagada: todos los asistentes funcionan sin llamadas de red',async()=>{
 process.env.AI_EXTERNAL_ENABLED='false';process.env.AI_MATCH_ENABLED='true';process.env.AI_PROVIDER='gemini';
 const ai=require('../src/services/aiService');
 let requests=0;const previous=global.fetch;global.fetch=async()=>{requests++;throw new Error('La red no debe usarse');};
 try{
  const result=await ai.enhanceJobDescription('Se requiere experiencia en JavaScript.');
  assert.ok(result.enhancedDescription.includes('JavaScript'));
  assert.equal(typeof await ai.formatJobDescriptionPresentation('Se requiere SQL.'),'string');
  assert.ok(Array.isArray(await ai.extractSuggestedTags('JavaScript y SQL')));
  await ai.generateApplicationCoach({job:{title:'Programador',requirements:'SQL'},profile:{skills:['SQL']}});
  await ai.calculateJobCompatibility({});
  assert.equal(requests,0);
 }finally{global.fetch=previous;}
});

test('la matriz nunca envía el perfil a IA externa, incluso con flags activas', async () => {
 process.env.AI_EXTERNAL_ENABLED='true'; process.env.AI_MATCH_ENABLED='true'; process.env.AI_PROVIDER='ollama';
 const ai=require('../src/services/aiService'); const originalFetch=global.fetch; let calls=0;
 global.fetch=async()=>{calls++; throw new Error('No debe enviarse el perfil');};
 try { for (const provider of ['ollama', 'gemini']) {
  process.env.AI_PROVIDER=provider;
  const result=await ai.generateApplicationCoach({studentProfile:{skills:['SQL']},job:{title:'Analista',requirements:'SQL'}});
  assert.equal(calls,0); assert.equal(result.source,'fallback'); assert.ok(result.rows.length);
 } } finally {global.fetch=originalFetch; delete process.env.AI_EXTERNAL_ENABLED; delete process.env.AI_MATCH_ENABLED; delete process.env.AI_PROVIDER;}
});
