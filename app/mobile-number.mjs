// Keep Indian subscriber numbers in one format throughout the local register.
export function indianMobile(value, label='mobile number', previous='') {
  const input=String(value??'').trim();
  if(!input)return '';
  if(input===previous)return input; // Existing imported contacts remain editable.
  const compact=input.replace(/[\s()-]/g,'');
  const local=compact.startsWith('+91')?compact.slice(3):compact;
  if(!/^[6-9]\d{9}$/.test(local))throw new Error(`Enter a 10-digit Indian ${label}.`);
  return input;
}
