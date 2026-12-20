const mediaTypes=['image/jpeg','image/png','image/webp'];
const starterPhotos=new Map([
  ["milk bread loaf","/images/milk-bread.jpg"],
  ["multigrain loaf","/images/multigrain-loaf.jpg"],
  ["butter bun","/images/butter-bun.jpg"],
  ["chocolate cake slice","/images/chocolate-cake.jpg"],
  ["vanilla cake slice","/images/vanilla-cake.jpg"],
  ["butter croissant","/images/croissant.jpg"],
  ["vegetable puff","/images/vegetable-puff.jpg"],
  ["chocolate cookie","/images/chocolate-cookie.jpg"],
  ["idli plate","/images/idli.jpg"],
  ["masala dosa","/images/masala-dosa.jpg"],
  ["medu vada","/images/medu-vada.jpg"],
  ["onion uttapam","/images/onion-uttapam.jpg"],
  ["paneer rice bowl","/images/paneer-rice.jpg"],
  ["chicken biryani","/images/chicken-biryani.jpg"],
  ["vegetable meals","/images/vegetable-meals.jpg"],
  ["dal rice bowl","/images/dal-rice.jpg"],
  ["paneer sandwich","/images/paneer-sandwich.jpg"],
  ["masala fries","/images/masala-fries.jpg"],
  ["samosa","/images/samosa.jpg"],
  ["filter coffee","/images/filter-coffee.jpg"],
  ["masala chai","/images/masala-chai.jpg"],
  ["mint lime soda","/images/mint-lime-soda.jpg"],
  ["cold coffee","/images/cold-coffee.jpg"],
  ["gulab jamun","/images/gulab-jamun.jpg"],
  ["vanilla scoop","/images/vanilla-scoop.jpg"],
  ["ghee pongal","/images/ghee-pongal.jpg"]
]);
export const starterPhoto=item=>item.hideStarterPhoto?undefined:starterPhotos.get(item.name?.trim().toLowerCase());
const urls=new Map();
let database;
let databaseName='eromart-product-photos';
export function usePhotoRegister(key) {
  databaseName+='::'+key;
}

function openPhotos() {
  database ??= new Promise((resolve,reject)=>{
    const request=indexedDB.open(databaseName,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(new Error('Product photo storage is unavailable on this device.'));
  }).catch(error=>{database=undefined;throw error;});
  return database;
}

async function photoStore(mode,action) {
  const db=await openPhotos();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('photos',mode);
    const request=action(transaction.objectStore('photos'));
    transaction.oncomplete=()=>resolve(request.result);
    transaction.onabort=()=>reject(new Error('The photo could not be saved. Check browser storage and try again.'));
  });
}

export const listPhotoIds=()=>photoStore('readonly',store=>store.getAllKeys());

export async function storeProductPhoto(id,file) {
  if (!file?.size || !mediaTypes.includes(file.type) || file.size>12*1024*1024) {
    throw new Error('Choose a JPG, PNG or WebP image up to 12 MB.');
  }
  let bitmap;
  try { bitmap=await createImageBitmap(file); }
  catch { throw new Error('This image could not be opened. Try another JPG, PNG or WebP.'); }
  let blob;
  try {
    const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext('2d');
    context.fillStyle='#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.78));
  } finally { bitmap.close(); }
  if (!blob) throw new Error('The image could not be prepared.');
  await photoStore('readwrite',store=>store.put(blob,id));
  releasePhoto(id);
}

function releasePhoto(id) {
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  urls.delete(id);
}
export async function deleteProductPhoto(id) {
  await photoStore('readwrite',store=>store.delete(id));
  releasePhoto(id);
}

// Restore the previous photo if the register cannot commit its matching metadata.
export async function withProductPhoto(id,file,remove,action) {
  if(!file&&!remove)return action();
  const previous=await photoStore('readonly',store=>store.get(id));
  try {
    if(file)await storeProductPhoto(id,file);else await deleteProductPhoto(id);
    return await action();
  }catch(error){
    await photoStore('readwrite',store=>previous?store.put(previous,id):store.delete(id));
    releasePhoto(id);
    throw error;
  }
}

async function loadImage(image) {
  if (!image.isConnected) return;
  const id=image.dataset.itemPhoto;
  if (!urls.has(id)) {
    const blob=await photoStore('readonly',store=>store.get(id));
    if (blob&&!urls.has(id)) urls.set(id,URL.createObjectURL(blob));
  }
  if (image.isConnected&&urls.has(id)) image.src=urls.get(id);
}

let observer;
export function loadVisiblePhotos(root) {
  if (!globalThis.IntersectionObserver) {
    for (const image of root.querySelectorAll('img[data-item-photo]')) loadImage(image).catch(()=>{});
    return;
  }
  observer?.disconnect();
  observer ??= new IntersectionObserver(entries=>{
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      loadImage(entry.target).catch(()=>{});
    }
  },{rootMargin:'160px'});
  for (const image of root.querySelectorAll('img[data-item-photo]')) observer.observe(image);
}

export async function exportPhotos() {
  const ids=await listPhotoIds();
  const blobs=await photoStore('readonly',store=>store.getAll());
  const entries=await Promise.all(blobs.map((blob,index)=>new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve([ids[index],reader.result]);
    reader.onerror=()=>reject(new Error('A product photo could not be read.'));
    reader.readAsDataURL(blob);
  })));
  return Object.fromEntries(entries);
}

export function decodePhotos(photos) {
  return Object.entries(photos).map(([id,url])=>{
    const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(url);
    if (!match) throw new Error('This backup contains an invalid product photo.');
    return [id,new Blob([Uint8Array.from(atob(match[2]),char=>char.charCodeAt(0))],{type:match[1]})];
  });
}

export async function replacePhotos(entries) {
  await photoStore('readwrite',store=>{
    const request=store.clear();
    for (const [id,blob] of entries) store.put(blob,id);
    return request;
  });
  for (const id of [...urls.keys()]) releasePhoto(id);
}
