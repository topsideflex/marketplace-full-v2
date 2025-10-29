import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function useAuth(){
  const [token,setToken] = useState(localStorage.getItem('token')||'');
  const [user,setUser] = useState(localStorage.getItem('user')? JSON.parse(localStorage.getItem('user')) : null);
  function setAuth(t,u){ setToken(t); setUser(u); localStorage.setItem('token',t); localStorage.setItem('user',JSON.stringify(u)); }
  function logout(){ setToken(''); setUser(null); localStorage.removeItem('token'); localStorage.removeItem('user'); }
  return {token,user,setAuth,logout};
}

function Header({user,logout}){
  return <header>
    <nav>
      <Link to="/">Home</Link>
      <Link to="/watchlist">Watchlist</Link>
      {user && user.role==='seller' && <Link to="/sell">Sell</Link>}
      {user && <Link to={`/profile/${user.id}`}>Profile</Link>}
    </nav>
    <div style={{marginLeft:'auto'}}>
      {user? (<span>Hi, {user.name} <button onClick={logout}>Logout</button></span>) : <>
        <Link to="/auth">Login/Register</Link>
      </>}
    </div>
  </header>;
}

function CategoryPicker({cats, value, onChange}){
  return <select value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">All categories</option>
    {cats.flat.map(c=>(<option key={c.id} value={c.id}>{c.name}</option>))}
  </select>;
}

function Home(){
  const [cats,setCats] = useState({flat:[], tree:[]});
  const [items,setItems] = useState({items:[], total:0, page:1, page_size:20});
  const [searchParams,setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const cat = searchParams.get('cat') || '';
  const sort = searchParams.get('sort') || '';
  const page = Number(searchParams.get('page') || '1');

  useEffect(()=>{ fetchCats(); },[]);
  useEffect(()=>{ fetchItems(); },[q,cat,sort,page]);

  async function fetchCats(){
    const r = await fetch(API + '/api/categories');
    const j = await r.json();
    setCats(j);
  }
  async function fetchItems(){
    const params = new URLSearchParams();
    if(q) params.set('search', q);
    if(cat) params.set('category_id', cat);
    if(sort) params.set('sort', sort);
    params.set('page', page);
    const r = await fetch(API + '/api/listings?' + params.toString());
    const j = await r.json();
    setItems(j);
  }

  return <div className="container">
    <div className="row">
      <input placeholder="Search..." defaultValue={q} onKeyDown={e=>{ if(e.key==='Enter'){ const v=e.currentTarget.value; const params=new URLSearchParams(Object.fromEntries(searchParams)); if(v) params.set('q',v); else params.delete('q'); setSearchParams(params); }}} />
      <CategoryPicker cats={cats} value={cat} onChange={v=>{ const p=new URLSearchParams(Object.fromEntries(searchParams)); if(v) p.set('cat',v); else p.delete('cat'); p.set('page','1'); setSearchParams(p); }}/>
      <select value={sort} onChange={e=>{ const p=new URLSearchParams(Object.fromEntries(searchParams)); const v=e.target.value; if(v) p.set('sort',v); else p.delete('sort'); setSearchParams(p);} }>
        <option value="">Sort: newest</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
      </select>
    </div>

    <p className="muted">{items.total} results</p>
    <div className="grid">
      {items.items.map(it=>(
        <div key={it.id} className="card">
          <h3>{it.title} {it.auction? '🏷️ auction':''}</h3>
          <p className="muted">{it.category_name} • seller: <Link to={`/seller/${it.seller_id}`}>{it.seller_name}</Link></p>
          <p>${it.price}</p>
          <div className="row">
            <Link to={`/item/${it.id}`}><button>View</button></Link>
            <WatchButton listingId={it.id} />
          </div>
        </div>
      ))}
    </div>

    <div className="row" style={{marginTop:16}}>
      <button disabled={page<=1} onClick={()=>{ const p=new URLSearchParams(Object.fromEntries(searchParams)); p.set('page', String(page-1)); setSearchParams(p); }}>Prev</button>
      <span>Page {items.page}</span>
      <button disabled={(items.page*items.page_size)>=items.total} onClick={()=>{ const p=new URLSearchParams(Object.fromEntries(searchParams)); p.set('page', String(page+1)); setSearchParams(p); }}>Next</button>
    </div>
  </div>
}

function useToken(){ return localStorage.getItem('token')||''; }

function WatchButton({listingId}){
  const token = useToken();
  const [watched,setWatched] = useState(false);
  async function toggle(){
    if(!token){ alert('Login to use watchlist'); return; }
    if(watched){
      await fetch(API + '/api/watchlist/' + listingId, {method:'DELETE', headers:{Authorization:'Bearer '+token}});
      setWatched(false);
    } else {
      await fetch(API + '/api/watchlist/' + listingId, {method:'POST', headers:{Authorization:'Bearer '+token}});
      setWatched(true);
    }
  }
  return <button onClick={toggle}>{watched? '♥ Watching' : '♡ Watch'}</button>;
}

function ItemPage(){
  const {id} = useParams();
  const [item,setItem] = useState(null);
  useEffect(()=>{ (async()=>{ const r=await fetch(API + '/api/listings/'+id); const j=await r.json(); setItem(j); })(); },[id]);
  if(!item) return <div className="container">Loading...</div>;
  return <div className="container">
    <h2>{item.title} {item.auction? '🏷️ auction':''}</h2>
    <p className="muted">{item.category_name} • seller: <Link to={'/seller/'+item.seller_id}>{item.seller_name}</Link></p>
    <p>{item.description}</p>
    <p><b>${item.price}</b></p>
    <WatchButton listingId={item.id} />
  </div>;
}

function SellerPage(){
  const {id} = useParams();
  const [items,setItems] = useState([]);
  useEffect(()=>{ (async()=>{ const r=await fetch(API + '/api/sellers/'+id+'/listings'); const j=await r.json(); setItems(j); })(); },[id]);
  return <div className="container">
    <h2>Seller Storefront</h2>
    <div className="grid">
      {items.map(it=>(
        <div key={it.id} className="card">
          <h3>{it.title}</h3>
          <p className="muted">{it.category_name}</p>
          <p>${it.price}</p>
          <Link to={'/item/'+it.id}><button>View</button></Link>
        </div>
      ))}
    </div>
  </div>;
}

function WatchlistPage(){
  const token = useToken();
  const [items,setItems] = useState([]);
  useEffect(()=>{ (async()=>{
    if(!token) return;
    const r=await fetch(API + '/api/watchlist', {headers:{Authorization:'Bearer '+token}});
    const j=await r.json(); setItems(j);
  })(); },[token]);
  if(!token) return <div className="container">Login to see your watchlist.</div>;
  return <div className="container">
    <h2>My Watchlist</h2>
    <div className="grid">
      {items.map(it=>(
        <div key={it.id} className="card">
          <h3>{it.title}</h3>
          <p>${it.price}</p>
          <Link to={'/item/'+it.id}><button>View</button></Link>
        </div>
      ))}
    </div>
  </div>;
}

function ProfilePage(){
  const {id} = useParams();
  const token = useToken();
  const [profile,setProfile] = useState(null);
  const [form,setForm] = useState({name:'',bio:'',location:''});
  const isOwn = (()=>{
    try{ const u = JSON.parse(localStorage.getItem('user')||'null'); return u && String(u.id)===String(id); }catch(e){ return false; }
  })();

  useEffect(()=>{ (async()=>{
    const r = await fetch(API + '/api/users/'+id);
    const j = await r.json();
    setProfile(j);
    setForm({name:j.name||'', bio:j.bio||'', location:j.location||''});
  })(); },[id]);

  async function save(e){
    e.preventDefault();
    const fd = new FormData();
    fd.append('name', form.name);
    fd.append('bio', form.bio);
    fd.append('location', form.location);
    if(form.avatarFile) fd.append('avatar', form.avatarFile);
    const r = await fetch(API + '/api/users/'+id, {method:'PUT', headers:{Authorization:'Bearer '+token}, body: fd});
    if((await r.json()).ok){ alert('Saved'); }
  }

  if(!profile) return <div className="container">Loading...</div>;
  return <div className="container">
    <h2>Profile</h2>
    <div className="row">
      <img src={API + '/api/users/'+id+'/avatar'} onError={(e)=>{e.currentTarget.style.display='none';}} width="80"/>
      <div>
        <div><b>{profile.name}</b> <span className="muted">({profile.role})</span></div>
        <div className="muted">{profile.location}</div>
      </div>
    </div>
    <p style={{whiteSpace:'pre-wrap'}}>{profile.bio}</p>
    {isOwn && <form onSubmit={save}>
      <h3>Edit Profile</h3>
      <input placeholder="Name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><br/>
      <input placeholder="Location" value={form.location} onChange={e=>setForm({...form,location:e.target.value})}/><br/>
      <textarea placeholder="Bio" value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})}/><br/>
      <input type="file" accept="image/*" onChange={e=>setForm({...form,avatarFile:e.target.files?.[0]})}/><br/>
      <button type="submit">Save</button>
    </form>}
  </div>;
}

function SellPage(){
  const token = useToken();
  const [cats,setCats] = useState({flat:[]});
  const [form,setForm] = useState({title:'',description:'',price:'',category_id:'',auction:false, imageFile:null});
  useEffect(()=>{ (async()=>{ const r=await fetch(API + '/api/categories'); const j=await r.json(); setCats(j); })(); },[]);
  async function create(e){
    e.preventDefault();
    const fd = new FormData();
    fd.append('title', form.title);
    fd.append('description', form.description);
    fd.append('price', form.price);
    fd.append('category_id', form.category_id);
    fd.append('auction', form.auction ? '1' : '0');
    if(form.imageFile) fd.append('image', form.imageFile);
    const r = await fetch(API + '/api/listings', {method:'POST', headers:{Authorization:'Bearer '+token}, body: fd});
    const j = await r.json();
    if(j.id){ alert('Listing created'); }
  }
  if(!token) return <div className="container">Login as a seller to list items.</div>;
  return <div className="container">
    <h2>Create a Listing</h2>
    <form onSubmit={create}>
      <input placeholder="Title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/><br/>
      <textarea placeholder="Description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} required/><br/>
      <input placeholder="Price" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} /><br/>
      <select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}>
        <option value="">Select category</option>
        {cats.flat.map(c=>(<option key={c.id} value={c.id}>{c.name}</option>))}
      </select><br/>
      <label><input type="checkbox" checked={form.auction} onChange={e=>setForm({...form,auction:e.target.checked})}/> Auction</label><br/>
      <input type="file" accept="image/*" onChange={e=>setForm({...form,imageFile:e.target.files?.[0]})}/><br/>
      <button type="submit">Create</button>
    </form>
  </div>;
}

function AuthPage({setAuth}){
  const nav = useNavigate();
  async function registerSeller(){
    const r = await fetch(API + '/api/register', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name:'Seller',email:'seller@example.com',password:'pass',role:'seller'})});
    const j = await r.json(); if(j.token){ setAuth(j.token, j.user); nav('/'); }
  }
  async function loginSeller(){
    const r = await fetch(API + '/api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({email:'seller@example.com',password:'pass'})});
    const j = await r.json(); if(j.token){ setAuth(j.token, j.user); nav('/'); }
  }
  async function registerBuyer(){
    const r = await fetch(API + '/api/register', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name:'Buyer',email:'buyer@example.com',password:'pass',role:'buyer'})});
    const j = await r.json(); if(j.token){ setAuth(j.token, j.user); nav('/'); }
  }
  async function loginBuyer(){
    const r = await fetch(API + '/api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({email:'buyer@example.com',password:'pass'})});
    const j = await r.json(); if(j.token){ setAuth(j.token, j.user); nav('/'); }
  }
  return <div className="container">
    <h2>Auth</h2>
    <div className="row">
      <button onClick={registerSeller}>Register Seller (demo)</button>
      <button onClick={loginSeller}>Login Seller (demo)</button>
      <button onClick={registerBuyer}>Register Buyer (demo)</button>
      <button onClick={loginBuyer}>Login Buyer (demo)</button>
    </div>
  </div>;
}

function App(){
  const {token,user,setAuth,logout} = useAuth();
  return <BrowserRouter>
    <Header user={user} logout={logout} />
    <Routes>
      <Route path="/" element={<Home/>} />
      <Route path="/item/:id" element={<ItemPage/>} />
      <Route path="/seller/:id" element={<SellerPage/>} />
      <Route path="/watchlist" element={<WatchlistPage/>} />
      <Route path="/profile/:id" element={<ProfilePage/>} />
      <Route path="/sell" element={<SellPage/>} />
      <Route path="/auth" element={<AuthPage setAuth={setAuth}/>} />
    </Routes>
  </BrowserRouter>;
}

createRoot(document.getElementById('root')).render(<App/>);
