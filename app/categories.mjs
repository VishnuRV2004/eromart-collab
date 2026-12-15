const cleaned=value=>String(value ?? '').trim().replace(/\s+/g,' ');
const key=value=>cleaned(value).toLocaleLowerCase();
export const categoryMatches=(name,selected)=>key(name)===key(selected);

export function categoryNames(state) {
  const names=new Map();
  for (const name of [...(state.categories ?? []).map(row=>row.name),...state.menu.map(item=>item.category)]) {
    if (cleaned(name)) names.set(key(name),names.get(key(name)) ?? cleaned(name));
  }
  return [...names.values()].sort((a,b)=>a.localeCompare(b));
}

export function saveCategory(state,value) {
  const name=cleaned(value);
  if (!name || name.length>40) throw new Error('Enter a category name up to 40 characters.');
  if (key(name)==='all') throw new Error('All is reserved for the billing filter. Choose another category name.');
  if (categoryNames(state).some(existing=>key(existing)===key(name))) throw new Error('This category already exists.');
  const record={id:crypto.randomUUID(),name};
  (state.categories ??= []).push(record);
  return record;
}

export function itemCategory(state,value) {
  return categoryNames(state).find(name=>key(name)===key(value)) ?? saveCategory(state,value).name;
}
