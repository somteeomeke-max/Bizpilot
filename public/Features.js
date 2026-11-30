let editB=null,editI=null;
function bBtn(){return document.querySelector('button[onclick="addBooking()"]')}
function iBtn(){return document.querySelector('button[onclick="addInvoice()"]')}
function resetB(){editB=null;["bn","bs","bd","bt"].forEach(k=>$(k).value="");bBtn().textContent="Add booking";$("cancelB").style.display="none"}
function resetI(){editI=null;["ic","ide","ia"].forEach(k=>$(k).value="");iBtn().textContent="Add invoice";$("cancelI").style.display="none"}
(function(){
  const cb=document.createElement("button");
  cb.id="cancelB";cb.className="link";cb.textContent="Cancel edit";cb.style.display="none";cb.onclick=resetB;
  bBtn().after(cb);
  const ci=document.createElement("button");
  ci.id="cancelI";ci.className="link";ci.textContent="Cancel edit";ci.style.display="none";ci.onclick=resetI;
  iBtn().after(ci);
})();
const RED='style="background:#c00"';
async function load(){
  if(!token)return;
  try{
    const b=await api("/bookings"),i=await api("/invoices");
    window._b=b;window._i=i;
    $("bl").innerHTML=b.length?b.map(x=>'<div class="item"><b>'+esc(x.customerName)+'</b> - '+esc(x.service)+'<br>'+esc(x.date)+' '+esc(x.time)+'<br><button class="small" onclick="editBooking('+Number(x.id)+')">Edit</button> <button class="small" '+RED+' onclick="delBooking('+Number(x.id)+')">Delete</button></div>').join(""):"No bookings yet";
    $("il").innerHTML=i.length?i.map(x=>'<div class="item"><b>'+esc(x.customerName)+'</b> - '+esc(x.description)+'<br>$'+esc(x.amount)+' <span class="'+esc(x.status)+'">'+esc(x.status)+'</span><br>'+(x.status==="unpaid"?'<button class="small" onclick="pay('+Number(x.id)+')">Mark paid</button> ':'')+'<button class="small" onclick="editInvoice('+Number(x.id)+')">Edit</button> <button class="small" '+RED+' onclick="delInvoice('+Number(x.id)+')">Delete</button></div>').join(""):"No invoices yet";
  }catch(e){}
}
async function addBooking(){
  try{
    const body={customerName:$("bn").value,service:$("bs").value,date:$("bd").value,time:$("bt").value};
    if(editB)await api("/bookings/"+editB,"PUT",body);else await api("/bookings","POST",body);
    resetB();load();
  }catch(e){alert(e.message)}
}
async function addInvoice(){
  try{
    const body={customerName:$("ic").value,description:$("ide").value,amount:Number($("ia").value)};
    if(editI)await api("/invoices/"+editI,"PUT",body);else await api("/invoices","POST",body);
    resetI();load();
  }catch(e){alert(e.message)}
}
function editBooking(id){
  const x=(window._b||[]).find(y=>y.id===id);if(!x)return;
  $("bn").value=x.customerName;$("bs").value=x.service;$("bd").value=x.date;$("bt").value=x.time;
  editB=id;bBtn().textContent="Save changes";$("cancelB").style.display="block";
  $("bn").scrollIntoView({behavior:"smooth",block:"center"});
}
function editInvoice(id){
  const x=(window._i||[]).find(y=>y.id===id);if(!x)return;
  $("ic").value=x.customerName;$("ide").value=x.description;$("ia").value=x.amount;
  editI=id;iBtn().textContent="Save changes";$("cancelI").style.display="block";
  $("ic").scrollIntoView({behavior:"smooth",block:"center"});
}
async function delBooking(id){
  if(!confirm("Delete this booking?"))return;
  try{await api("/bookings/"+id,"DELETE");if(editB===id)resetB();load()}catch(e){alert(e.message)}
}
async function delInvoice(id){
  if(!confirm("Delete this invoice?"))return;
  try{await api("/invoices/"+id,"DELETE");if(editI===id)resetI();load()}catch(e){alert(e.message)}
}
load();
