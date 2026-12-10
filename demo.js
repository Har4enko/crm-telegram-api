const mode=process.argv[2]||'valid';
const lead={name:'Demo Customer',phone:'+447700900123',email:'demo@example.com',country:'GB',product:'Kaito 2-seater sofa, charcoal',quantity:1,comment:'Test submission only'};
if(mode==='invalid') lead.quantity=0;
if(mode==='failure') lead.comment='Telegram failure test';
if(!['valid','invalid','unauthorized','failure'].includes(mode)) throw Error('Unknown demo mode');
const response=await fetch(`http://127.0.0.1:${process.env.PORT}/leads`,{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':mode==='unauthorized'?'wrong-key':process.env.API_KEY},body:JSON.stringify(lead)});
console.log(`HTTP ${response.status}`);console.log(await response.text());
