/* Backstage standard date display: DD/MM/YY. Stored dates remain ISO (YYYY-MM-DD). */
(function(){
  if(window.__backstageDateFormatBV194)return;
  window.__backstageDateFormatBV194=true;
  var nativeDate=Date.prototype.toLocaleDateString;
  var nativeDateTime=Date.prototype.toLocaleString;
  function isInternalLocale(locale){return String(locale||'').toLowerCase()==='en-ca';}
  Date.prototype.toLocaleDateString=function(locale,options){
    if(isInternalLocale(locale))return nativeDate.call(this,locale,options);
    var opts=options||{};
    /* Month/year-only headings and weekday-only labels retain their existing presentation. */
    if(options && !('day' in opts))return nativeDate.call(this,locale||'en-GB',options);
    var fmt={day:'2-digit',month:'2-digit',year:'2-digit'};
    if(opts.weekday)fmt.weekday=opts.weekday;
    return new Intl.DateTimeFormat('en-GB',fmt).format(this);
  };
  Date.prototype.toLocaleString=function(locale,options){
    if(isInternalLocale(locale))return nativeDateTime.call(this,locale,options);
    var opts=options||{};
    var hasDate= !options || ('day' in opts)||('month' in opts)||('year' in opts)||('weekday' in opts);
    if(!hasDate)return nativeDateTime.call(this,locale||'en-GB',options);
    var fmt={day:'2-digit',month:'2-digit',year:'2-digit'};
    if(opts.weekday)fmt.weekday=opts.weekday;
    ['hour','minute','second','hour12','hourCycle','timeZone','timeZoneName'].forEach(function(k){
      if(k in opts)fmt[k]=opts[k];
    });
    if(!('hour' in fmt) && !options){fmt.hour='2-digit';fmt.minute='2-digit';fmt.second='2-digit';}
    return new Intl.DateTimeFormat('en-GB',fmt).format(this);
  };
})();
