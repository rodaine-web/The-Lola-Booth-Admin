import './gallery-book-offers.css';

const offers=[
 {kind:'BOOK',title:'Photo Book',description:'A hardcover collection of your favorite photos.',price:'$149.99',image:'guest-photo-book',action:'Create a photo book'},
 {kind:'ALBUM',title:'Premium Event Album',description:'A layflat album that tells the story of the whole event.',price:'$499.99',image:'album-open',action:'Start an album'},
];

export default function GalleryBookOffers({onOrder,workspaceUrl,disabled=false}){
 return <section className="gallery-book-offers" aria-label="Photo books and albums">
  {offers.map(offer=><article key={offer.kind}>
   <img src={`/brand/keepsakes-approved/${offer.image}-480.webp`} alt="" loading="lazy"/>
   <div className="gallery-book-copy">
    <h2>{offer.title}</h2><p>{offer.description}</p><p>{offer.price} before shipping</p>
    {onOrder?<button type="button" disabled={disabled} onClick={()=>onOrder(offer.kind)}>{offer.action}</button>:<a href={workspaceUrl}>Order in Client Workspace</a>}
   </div>
  </article>)}
 </section>;
}
