import 'server-only';

export function setupMailReady(){
  return Boolean(process.env.GUARDIANS_BREVO_KEY?.trim() && process.env.GUARDIANS_CODE_FROM?.trim());
}

export async function sendSetupEmail(email:string,code:string){
  const apiKey=process.env.GUARDIANS_BREVO_KEY?.trim();
  const sender=process.env.GUARDIANS_CODE_FROM?.trim();
  if(!apiKey||!sender||!/^\d{6}$/.test(code))throw Error('Email delivery unavailable');
  const response=await fetch('https://api.brevo.com/v3/smtp/email',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
    headers:{'api-key':apiKey,'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify({
      sender:{name:'Guardians Dart Club',email:sender},to:[{email}],
      subject:'Your Guardians password setup code',
      textContent:'Your Guardians password setup code is '+code+'. It expires in 10 minutes. Never share it. If you did not request this, ignore this email.',
      htmlContent:'<div style="background:#090A10;color:#F4F5F8;padding:32px;font-family:Arial,sans-serif;border-top:4px solid #2F6BFF"><h2>Guardians Dart Club</h2><p>Enter this code on the device where you started password setup.</p><p style="font-size:36px;letter-spacing:6px;color:#FF7A1A;font-weight:bold">'+code+'</p><p>Expires in 10 minutes. Never share this code.</p><p>If you did not request a password, ignore this email.</p></div>'
    })
  });
  if(!response.ok || !(await response.json()).messageId)throw Error('Email delivery unavailable');
}
