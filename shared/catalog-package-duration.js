// Published pricing profiles are authoritative for commercial selections.
export function proposalCatalogPackage(row){
 const profile=row.pricing_profile;
 if(!profile||profile.virtual)return row;
 const hours=profile.serviceHours??profile.rentalHours;
 if(hours==null)return row;
 return {...row,included_hours:hours,duration:hours};
}

// Keep the general Catalog and Pricing inclusions editor on the same duration.
// Publication still creates an immutable version for new proposals.
export function catalogDurationPatch(before,input){
 const profile=input.pricing_profile||before.pricing_profile;
 if(!profile||profile.virtual||profile.perEventRental)return {};
 const field=profile.experience==='audio'?'rentalHours':'serviceHours';
 let hours;
 if(input.pricing_profile)hours=profile[field];
 else if(Object.hasOwn(input,'included_hours')&&(Number(input.included_hours)!==Number(before.included_hours)||Number(input.included_hours)!==Number(profile[field])))hours=input.included_hours;
 else if(Object.hasOwn(input,'duration')&&(Number(input.duration)!==Number(before.duration)||Number(input.duration)!==Number(profile[field])))hours=input.duration;
 else return {};
 if(hours==null||hours==='')return {included_hours:null,duration:null,pricing_profile:{...profile,[field]:null}};
 hours=Number(hours);
 if(!Number.isInteger(hours)||hours<1||hours>(field==='rentalHours'?168:24))throw new RangeError('Package hours must be a whole number within the supported service or rental duration.');
 return {included_hours:hours,duration:hours,pricing_profile:{...profile,[field]:hours}};
}
