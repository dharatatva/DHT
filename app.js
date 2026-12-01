let rows=[];
document.getElementById('date').valueAsDate=new Date();
image.onchange=e=>{
 const f=e.target.files[0];
 if(!f)return;
 const r=new FileReader();
 r.onload=x=>{preview.src=x.target.result;preview.classList.remove('d-none');}
 r.readAsDataURL(f);
};
function render(){
 const tb=document.querySelector('#tbl tbody');
 tb.innerHTML='';
 let total=0,qty=0;
 rows.forEach((r,i)=>{
 total+=r.cost; qty+=r.qty;
 tb.innerHTML+=`<tr>
 <td>${i+1}</td>
 <td>${r.name}</td>
 <td>${r.unit}</td>
 <td>${r.price}</td>
 <td>${r.qty}</td>
 <td>${r.cost.toFixed(2)}</td>
 <td><button onclick="del(${i})">Delete</button></td>
 </tr>`;
 });
 grand.textContent=total.toFixed(2);
 count.textContent=rows.length;
 totalQty.textContent=qty;
 totalCost.textContent='₹'+total.toFixed(2);
}
function addRow(){
 const name=ingredient.value.trim();
 const unit=document.getElementById('unit').value;
 const price=parseFloat(document.getElementById('price').value);
 const qty=parseFloat(document.getElementById('qty').value);
 if(!name||isNaN(price)||isNaN(qty))return alert('Fill all fields');
 rows.push({name,unit,price,qty,cost:price*qty});
 ingredient.value='';price.value='';qty.value='';
 render();
}
function del(i){rows.splice(i,1);render();}
search.oninput=e=>{
 const v=e.target.value.toLowerCase();
 document.querySelectorAll('#tbl tbody tr').forEach(tr=>{
 tr.style.display=tr.children[1].textContent.toLowerCase().includes(v)?'':'none';
 });
}
