'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('carga reconoce200/201 válidos al alternar guardados sin esconder4xx/5xx',()=>{const{isExpectedStatus}=require('../scripts/load-pilot');assert.equal(isExpectedStatus(201,{expectedStatuses:[200,201]}),true);assert.equal(isExpectedStatus(200,{expectedStatus:200}),true);assert.equal(isExpectedStatus(503,{expectedStatuses:[200,201]}),false);assert.equal(isExpectedStatus(null,{expectedStatuses:[200,201]}),false);});
