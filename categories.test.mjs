import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState} from './app/pos.mjs';
import {categoryNames,categoryMatches,saveCategory,itemCategory} from './app/categories.mjs';
import {createBackup,readBackup,normalizeState} from './app/backup.mjs';

test('categories can exist before items and survive backup, restore and older register migration',()=>{
  const state=initialState([{id:'one',category:'Cakes'},{id:'two',category:'cakes'}]);
  const saved=saveCategory(state,'  Wedding   cakes  ');
  assert.equal(saved.name,'Wedding cakes');
  assert.deepEqual(categoryNames(state),['Cakes','Wedding cakes']);
  assert.equal(itemCategory(state,'  WEDDING cakes '),'Wedding cakes');
  assert.equal(state.categories.length,1);
  assert.ok(categoryMatches(' cakes ','Cakes'));
  assert.deepEqual(readBackup(createBackup(state)).state.categories,state.categories);
  delete state.categories;normalizeState(state);
  assert.deepEqual(categoryNames(state),['Cakes']);
});

test('category creation rejects duplicate, reserved, blank and overlong names before mutation',()=>{
  const state=initialState([{category:'Drinks'}]);
  for(const name of ['drinks',' ALL ',' ','x'.repeat(41)]) {
    assert.throws(()=>saveCategory(state,name));
    assert.deepEqual(state.categories,[]);
  }
  assert.equal(itemCategory(state,'Birthday cakes'),'Birthday cakes');
  assert.equal(itemCategory(state,'birthday CAKES'),'Birthday cakes');
  assert.equal(state.categories.length,1);
  const restored=readBackup(createBackup(state)).state;
  assert.deepEqual(categoryNames(restored),['Birthday cakes','Drinks']);
});
