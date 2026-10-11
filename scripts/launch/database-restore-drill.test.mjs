import {test} from 'node:test';import assert from 'node:assert/strict';import {restoreSource} from './database-restore-drill.mjs';
test('permits only disposable test sources and rejects production names or command injection',()=>{
 assert.deepEqual(restoreSource('stimapulse-private-invite-tests','stima_launch_tests'),{container:'stimapulse-private-invite-tests',database:'stima_launch_tests'});
 for(const [container,database] of [['production','neondb'],['stimapulse-private-invite-tests','neondb'],['stimapulse-test;rm -rf x-tests','stima_security']]) assert.throws(()=>restoreSource(container,database));
});
