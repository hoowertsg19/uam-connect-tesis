'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {bootstrapAdmin}=require('../scripts/create-admin');
test('bootstrap no eleva cuentas existentes ni resetea contraseñas',async()=>{let writes=0;const db={user:{findUnique:async()=>({id:'u',role:'STUDENT'}),update:async()=>{writes++;}}};await assert.rejects(bootstrapAdmin(db,{email:'prueba@example.invalid',password:'AdminPrueba2026!'}),/existe/);assert.equal(writes,0);db.user.findUnique=async()=>({id:'u',role:'ADMIN'});assert.deepEqual(await bootstrapAdmin(db,{email:'prueba@example.invalid',password:'AdminPrueba2026!'}),{created:false});assert.equal(writes,0);});
test('bootstrap exige contraseña fuerte y no consulta BD para datos inválidos',async()=>{let reads=0;await assert.rejects(bootstrapAdmin({user:{findUnique:async()=>{reads++;}}},{email:'prueba@example.invalid',password:'debil'}));assert.equal(reads,0);});
