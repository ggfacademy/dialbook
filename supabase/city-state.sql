-- City and State on every lead (Dec 2026).
-- Facebook forms that ask "State" kept the answer only in the form answers, WhatsApp enquiries had no city
-- at all, and there was no State field. This adds:
--   * leads.state, filled automatically: the form's State answer if it is a real state, otherwise worked out
--     from the City (about 600 towns of South India, their usual short forms and spellings, and a PIN code
--     written in the city).
--   * a City picked up from a form question with a custom name ("your_city", "which district..."), and a
--     tidier City ("CHENNAI" / "chennai" -> "Chennai").
--   * State on leads that already exist, worked out the same way (their "last updated" time is left alone).
-- Anything typed by hand wins: a State typed by a person is kept (known spellings are tidied, "tamilnadu" ->
-- "Tamil Nadu"). If the City changes and the State was not changed with it, the State follows the new City.

alter table public.leads add column if not exists state text;

create table if not exists public.city_states (name text primary key, state text not null);
alter table public.city_states enable row level security;
drop policy if exists city_states_read on public.city_states;
create policy city_states_read on public.city_states for select to authenticated using (true);

insert into public.city_states(name, state)
select distinct on (n) n, v.state from (values
  ('Tamil Nadu', 'adyar|ambattur|ambur|anna nagar|anthiyur|arakkonam|arakonam|arani|aranthangi|arcot|ariyalur|arni|aruppukottai|attur|avadi|ayanavaram|batlagundu|bhavani|bodi|bodinayakanur|cbe|chengalpattu|chengalpet|chengam|chennai|cheyyar|chidambaram|chinnasalem|chn|chromepet|coimbatore|coonoor|cuddalore|cumbum|devakottai|dharapuram|dharmapuri|dindigul|dindivanam|dindugal|dindugul|ecr|egmore|ennore|erode|gingee|gobi|gobichettipalayam|gopichettipalayam|gudiyatham|gudiyattam|guduvanchery|guindy|harur|hosur|jayankondam|kadalur|kallakurichi|kallakuruchi|kalpakkam|kamuthi|kancheepuram|kanchipuram|kangayam|kanniyakumari|kanyakumari|karaikudi|karur|kattumannarkoil|kirshnakiri|kodaikanal|kodambakkam|kolathur|komarapalayam|kovai|kovilpatti|koyambedu|krishnagiri|krishnakiri|kulithalai|kumarapalayam|kumbakonam|madhavaram|madhurai|madhuranthagam|madipakkam|madras|madurai|madurantakam|maduravoyal|mailaduthurai|manamadurai|manaparai|manapparai|mannargudi|mannarkudi|marthandam|mayiladuthurai|medavakkam|melmaruvathur|mettupalayam|mettur|minjur|musiri|mylapore|nagapattinam|nagarcoil|nagercoil|namakkal|nellai|neyveli|oddanchatram|omr|ooty|osur|palani|palladam|pallavaram|panruti|paramakudi|pattukkottai|pattukottai|pennadam|peraiyur|perambalur|perambur|peravurani|periyakulam|perundurai|perungudi|pollachi|polur|ponneri|poonamallee|porur|pudhukottai|pudukkottai|pudukottai|rajapalayam|ramanathapuram|ramnad|ranipet|rasipuram|red hills|redhills|royapuram|saidapet|salem|sankarankovil|sathyamangalam|sattur|selaiyur|sholinganallur|singampunari|sirkali|sirkazhi|sivaganga|sivagangai|sivagasi|sivakangai|sivakasi|sriperumbudur|srivilliputhur|srivilliputtur|t n|t nagar|t nelveli|tambaram|tamil|tamil nadu|tamil nadu india|tamilnad|tamilnadu|tamizhnadu|tanjavur|tanjore|tenkasi|thambaram|thanjavur|theni|thenkasi|thindivanam|thiruchirappalli|thirumanur|thirunelveli|thirupathur|thiruppur|thirupur|thiruthani|thiruthuraipoondi|thiruvallur|thiruvanamalai|thiruvanmiyur|thiruvannamalai|thiruvarur|thiruvottiyur|thoothukudi|thuraiyur|thuthukudi|tindivanam|tirchy|tiruchchirappalli|tiruchendur|tiruchengode|tiruchirapalli|tiruchirappalli|tirumangalam|tirunelveli|tirupathur|tirupattur|tiruppur|tirupur|tiruthani|tiruttani|tiruvallur|tiruvannamalai|tiruvarur|tiruverkadu|tiruvottiyur|tiruvottriyur|tn|tnagar|tondiarpet|trichirapalli|trichy|triplicane|tuticorin|tutucorin|tv malai|tvl|tvmalai|udhagamandalam|udumalaipettai|udumalpet|ulundurpet|urapakkam|usilampatti|uthangarai|vadalur|vandalur|vandavasi|vaniyambadi|vasudevanallur|velachery|vellore|villivakkam|villupuram|viluppuram|vilupuram|viralimalai|virudachalam|virudhachalam|virudhunagar|virudunagar|virugambakkam|viruthunagar|vriddhachalam|vyasarpadi|walajapet|ஈரோடு|கோயம்புத்தூர்|கோவை|சென்னை|சேலம்|தஞ்சாவூர்|தமிழ் நாடு|தமிழ்நாடு|திருச்சி|திருநெல்வேலி|மதுரை|வேலூர்'),
  ('Puducherry', 'karaikal|mahe|pondicherry|pondichery|pondichéry|pondy|pudhucherry|puducherry|yanam|புதுச்சேரி'),
  ('Andhra Pradesh', 'a p|addanki|adoni|amalapuram|amaravathi|amaravati|anakapalle|anakapalli|anantapur|anantapuram|ananthapur|andhra|andhra pradesh|andhrapradesh|andra|andra pradesh|andrapradesh|ap|bandar|bapatla|bezawada|bhimavaram|bobbili|chilakaluripet|chintalapudi|chirala|chittoor|cuddapah|darsi|dharmavaram|east godavari|eluru|gannavaram|giddalur|gudivada|gudur|guntakal|guntur|hindupur|jaggayyapet|jaggayyapeta|jammalamadugu|jangareddygudem|kadapa|kadiri|kakinada|kandukur|kanigiri|kavali|kovvur|krishna dist|kuppam|kurnool|macherla|machilipatnam|madanapalle|madanapalli|mandapeta|mangalagiri|markapur|markapuram|martur|naidupeta|nandigama|nandyal|nandyala|narasaraopet|narasaraopeta|narsipatnam|nasaraopet|nellore|nidadavole|ntr dist|nuzvid|ongole|palakollu|palasa|palnadu|parchur|parvathipuram|piduguralla|pithapuram|podile|ponnur|prakasam|proddatur|pulivendla|pulivendula|rajahmundry|rajam|rajamahendravaram|rajamundry|rajmundry|ramachandrapuram|ravulapalem|rayachoti|repalle|salur|samalkot|samalkota|sattenapalli|srikakulam|srikalahasti|sullurpeta|tadepalli|tadepalligudem|tadipatri|tanuku|tenali|tirupathi|tirupati|tiruvuru|tuni|uravakonda|venkatagiri|vij|vijayavada|vijayawada|vinukonda|visak|visakapatnam|visakhapatnam|vishakapatnam|vishakhapatnam|vissannapeta|vizag|vizayanagaram|vizianagaram|vuyyuru|west godavari|west gothavari|yemmiganur|yerragondapalem|ysr kadapa|ఆంధ్ర ప్రదేశ్|ఆంధ్రప్రదేశ్|కాకినాడ|గుంటూరు|తిరుపతి|నెల్లూరు|రాజమండ్రి|విజయవాడ|విశాఖపట్నం'),
  ('Telangana', 'adilabad|ameerpet|bellampalle|bellampalli|bhadrachalam|bhongir|bhuvanagiri|dilsukhnagar|gachibowli|gadwal|ghatkesar|godavarikhani|hanamkonda|hanumakonda|huzurnagar|hyd|hyderabad|hyderabd|hyderbad|hydrabad|jagityal|jagtial|jangaon|kamareddy|karimnagar|khammam|kodada|kompally|kothagudem|kothakudam|kukatpally|lb nagar|madhira|mahabubnagar|mahbubnagar|mancherial|medak|medchal|metpally|miryalaguda|nagarkurnool|nalgonda|nallakonda|narayanpet|nirmal|nizamabad|peddapalli|ramagundam|ranga reddy|rangareddy|sangareddy|sathupalli|sathupally|secunderabad|shadnagar|siddipet|sircilla|suryapet|tandur|telagana|telanagana|telangana|telengana|telugana|telungana|tg|ts|uppal|vikarabad|wanaparthy|warangal|ஹைதராபாத்|తెలంగాణ|వరంగల్|హైదరాబాద్'),
  ('Karnataka', 'bagalkot|ballari|bangalore|bangaluru|banglore|belagavi|belgaum|bellary|bengaluru|bidar|bijapur|blr|chamarajanagar|chikkaballapur|chikkamagaluru|chikmagalur|chitradurga|davanagere|davangere|dharwad|gadag|gulbarga|hassan|hosapete|hospet|hubballi|hubli|ka|kalaburagi|kalburgi|karnatak|karnataka|karwar|kgf|kolar|koppal|madikeri|mandya|mangalore|mangaluru|mysore|mysuru|raichur|ramanagara|shimoga|shivamogga|sindagi|tumakuru|tumkur|udupi|vijayapura|yadgir|yadgiri|ಕರ್ನಾಟಕ|ಬೆಂಗಳೂರು|ಮಂಡ್ಯ|ಮೈಸೂರು|ಹಾಸನ'),
  ('Kerala', 'alapi|alappuzha|alleppey|calicut|cochin|ernakulam|idukki|kannur|kasaragod|kerala|kl|kochi|kollam|kottayam|kozhikode|malappuram|palakkad|palghat|pathanamthitta|thiruvananthapuram|thrissur|trichur|trivandrum|wayanad|കേരളം'),
  ('Maharashtra', 'andheri|aurangabad|bombay|kolhapur|maharashtra|maharastra|mh|mumbai|nagpur|nashik|pune|solapur|thane'),
  ('Assam', 'assam'),
  ('Bihar', 'bihar|patna'),
  ('Chhattisgarh', 'chhattisgarh'),
  ('Delhi', 'delhi|ncr|new delhi'),
  ('Goa', 'goa|panaji'),
  ('Gujarat', 'ahmedabad|gujarat|rajkot|surat|vadodara'),
  ('Haryana', 'gurgaon|gurugram|haryana'),
  ('Himachal Pradesh', 'himachal pradesh'),
  ('Jammu and Kashmir', 'jammu|jammu and kashmir|kashmir'),
  ('Jharkhand', 'jharkhand'),
  ('Madhya Pradesh', 'madhya pradesh'),
  ('Odisha', 'bhubaneswar|cuttack|odisha|orissa'),
  ('Punjab', 'punjab'),
  ('Rajasthan', 'jaipur|rajasthan'),
  ('Uttar Pradesh', 'kanpur|lucknow|noida|uttar pradesh|varanasi'),
  ('Uttarakhand', 'uttarakhand'),
  ('West Bengal', 'calcutta|kolkata|wb|west bengal')
) v(state, names), lateral (select btrim(x) n from regexp_split_to_table(v.names, '\|') x) z where n <> ''
on conflict (name) do update set state = excluded.state;

-- More towns, the usual misspellings seen in the leads, and places abroad (State "Outside India").
insert into public.city_states(name, state)
select distinct on (n) n, v.state from (values
  ('Tamil Nadu', 'alangayam|alangudi|alangulam|ambasamudram|andimadam|annavasal|annur|aravakurichi|arumbakkam|avanashi|avinashi|ayothiapattinam|bargur|bhavanisagar|budalur|chennimalai|chetpet|cheyyur|chinnamanur|chrompet|denkanikottai|edappadi|gangavalli|gobichettipalaiyam|gudalur|gummidipoondi|gummidipundi|idappadi|illuppur|injambakkam|jolarpettai|kadathur|kadayanallur|kambam|kangeyam|kannamangalam|karamadai|karungal|kattupakkam|kaveripattinam|kayathar|keeranur|kelambakkam|kinathukadavu|kodumudi|kodungaiyur|kolapakkam|korattur|kotagiri|krishnarayapuram|kulithalai|kumbakonam|kundrathur|kuniyamuthur|lalgudi|madukkarai|mahabalipuram|mamallapuram|mambalam|mangadu|manmangalam|mannachanallur|marakkanam|melur|mettur dam|mogapair|mogappair|mohanur|mudukulathur|mulanur|muthupet|nagai|nambiyur|nanganallur|nannilam|natham|nazareth|nerkundram|nilakottai|nilgiris|nolambur|nungambakkam|omalur|orathanadu|palacode|palladam|pallikaranai|pallikonda|pallipalayam|panagudi|papanasam|paramathi|pennagaram|perundurai|perungalathur|pochampalli|podanur|pugalur|puliyangudi|ramapuram|rameshwaram|rameswaram|royapettah|sankagiri|sankarapuram|saravanampatti|sathy|sholinghur|sholingur|singanallur|sowcarpet|srimushnam|srirangam|sulur|thalaivasal|tharamangalam|tharamani|thirukoilur|thirukovilur|thirumullaivoyal|thiruninravur|thiruporur|thiruppuvanam|thiruvadanai|thiruvaiyaru|thiruverkadu|thiruvidaimarudur|thiruvonam|thogamalai|thondamuthur|thuckalay|thuraipakkam|tiruchengodu|tirukkovilur|tirumayam|tiruporur|tirupur|tiruvidaimarudur|tittagudi|udayarpalayam|ulunthurpet|uthangarai|uthiramerur|uthukottai|uthukuli|vadamadurai|vadapalani|vadavalli|valangaiman|valasaravakkam|vallioor|valliyur|valparai|vazhapadi|vedaranyam|velankanni|velayuthampalayam|vellakovil|velur|veppur|vilathikulam|vysarpadi|walajabad|west mambalam|yercaud'),
  ('Andhra Pradesh', 'chittur|addanki|agiripalli|akividu|allagadda|allur|amadalavalasa|amarapuram|amruthalur|anantapuramu|ananthapuramu|anathapur|annavaram|aspari|atmakur|atmakuru|attili|avanigadda|badvel|ballikurava|banaganapalle|banaganapalli|bantumilli|bapatla|bhattiprolu|bhimadole|bhimadolu|bhogapuram|bollapalli|buchireddipalem|chagallu|challapalle|challapalli|chandragiri|chebrolu|cheepurupalli|cherukupalli|chilakaluripeta|chilakalurupet|chimakurthi|chodavaram|cumbum ap|dachepalli|devarapalli|dhone|donakonda|dornala|duggirala|durgi|east gangavaram|gajuwaka|gampalagudem|ganapavaram|gannavaram|giddaluru|gokavaram|gollaprolu|gooty|gudiwada|gunturu|gurazala|hanuman junction|ichchapuram|indukurpet|inkollu|jaggampeta|jammalamadugu|jangareddigudem|jangareddygudam|kadiri|kalidindi|kalyandurg|kamalapuram|kamavarapukota|kanchikacherla|kandukuru|kanigiri|kankipadu|karamchedu|karempudi|kasibugga|kodur|koduru|koilkuntla|kolluru|kondapi|kovur|kuppam|kurichedu|madakasira|movva|mulakalacheruvu|mydukur|mylavaram|nagari|nagayalanka|naidupet|nandhyal|nandikotkur|narasannapeta|narasapuram|narsapur|narsapuram|narsaraopet|nuziveedu|nuzividu|palakonda|palamaner|pamarru|parchur|pathapatnam|pattikonda|pedakurapadu|pedana|peddapuram|penukonda|piler|pileru|podili|ponduru|ponnuru|punganur|puttaparthi|rajampet|rajampeta|rayadurg|rayadurgam|razole|repalle|santhamaguluru|satyavedu|singarayakonda|sompeta|srikalahasti|tadikonda|tadpatri|tangutur|tekkali|thullur|tripuranthakam|tsunduru|tuggali|udayagiri|ulavapadu|unguturu|vayalpad|vempalli|vemuru|venkatagiri|vetapalem|vijayanagaram|vijaywada|vinukonda|visakhapatanam|viskpatanam|vizianagram|vuyyuru|yemmiganur|yerraguntla|yerravaram'),
  ('Telangana', 'achampet|alampur|aler|alwal|ameenpur|amrabad|armoor|armur|asifabad|atmakur tg|attapur|bachupally|banswada|begumpet|bellampally|bhainsa|bhainsa town|bhongiri|bhupalpally|bodhan|chandanagar|charminar|chennur|chevella|chityal|choutuppal|devarakonda|dharmapuri tg|dichpally|ecil|gadwal town|gajwel|godavarikhani town|hanamakonda|hanmakonda|hayathnagar|husnabad|huzurabad|huzurnagar|hydarabaad|hyderabadi|ibrahimpatnam|ieeja|jadcherla|jagtial town|jammikunta|jangoan|jogipet|kagaznagar|kalwakurthy|kalwakurty|kapra|karim nagar|kodad|kollapur|kondapur|korutla|kosgi|kothakota|kubeer|lingampalli|luxettipet|madhapur|mahabub nagar|mahabubabad|mahbubabad|makthal|malkajgiri|mancherial town|mandamarri|manthani|manuguru|mehdipatnam|metpalli|miryalguda|miyapur|moinabad|mudhol tg|mulugu|nagole|nakrekal|nalgonda town|nampally|narayankhed|narayanpet|narsampet|nereducherla|new palvancha|nirmal town|nizamabad town|nizampet|palvancha|parkal|patancheru|pebbair|peddapally|rajendranagar|ramagundam town|ramannapet|sangareddy town|saroornagar|secundrabad|shamshabad|shankarpally|sircilla town|sirpur|station ghanpur|telegana|thorrur|tolichowki|utnoor|vanaparthy|vanasthalipuram|vemulawada|vemulawada town|wanaparthi|wrangle|yadagirigutta|yellandu|yellareddy|zaheerabad'),
  ('Karnataka', 'afzalpur|aland|anekal|arsikere|athani|aurad|badami|bagepalli|bailhongal|bangarapet|bangarpet|basavakalyan|basavana bagewadi|belur|bengalore|bhadravathi|bhadravati|bhalki|bilgi|birur|byadgi|challakere|channagiri|channapatna|channarayapatna|chikballapur|chikkbalapura|chikkodi|chiknayakanhalli|chincholi|chintamani|chittapur|davengere|devadurga|devanahalli|doddaballapur|gangavathi|gauribidanur|gokak|gubbi|gundlupet|gundlupete|hadagalli|hangal|harapanahalli|harihar|haveri|hirekerur|hiriyur|holalkere|holenarasipur|honnali|hosadurga|hoskote|hukkeri|humnabad|hungund|hunsur|ilkal|jagalur|jamkhandi|jewargi|kadur|kanakapura|khanapur ka|kottur|kr nagar|kr pet|krishnarajanagara|kudligi|kunigal|kushtagi|lingasugur|maddur|madhugiri|magadi|malavalli|malur|manvi|molakalmuru|muddebihal|mudhol|mulbagal|mundargi|nagamangala|nanjangud|nargund|nelamangala|nippani|pandavapura|pavagada|periyapatna|raibag|ramdurg|ranebennur||sakleshpur|sandur|sankeshwar|saundatti|savanur|sedam|shahapur|shiggaon|shikaripur|shorapur|sidlaghatta|sindhanur|sirsi|siruguppa|soraba|srinivaspur|srirangapatna|t narasipura|talikota|tarikere|tiptur|tumkur town|vijayapur|vijaypur|yelburga'),
  ('Kerala', 'adoor|aluva|angamaly|attingal|calucut|chalakudy|changanassery|chengannur|guruvayur|irinjalakuda|kalamassery|kalpetta|kanhangad|kattappana|kayamkulam|kodungallur|kondotty|kottarakkara|koyilandy|kumily|kunnamkulam|malapuram|mananthavady|manjeri|mannarkkad|munnar|muvattupuzha|neyyattinkara|nileshwar|ottapalam|pala|payyanur|perinthalmanna|perumbavoor|ponnani|punalur|shoranur|sulthan bathery|thalassery|thiruvalla|thodupuzha|thrippunithura|tirur|tiruvalla|trissur|vadakara|vaikom|varkala'),
  ('Maharashtra', 'ahmednagar|akola|amravati|beed|bhiwandi|chandrapur|chinchwad|dhule|dombivli|jalgaon|jalna|kalyan|latur|nanded|navi mumbai|osmanabad|panvel|parbhani|pimpri|ratnagiri|sangli|satara|ulhasnagar|vasai|vashi|virar|wardha|yavatmal'),
  ('Madhya Pradesh', 'bhopal|gwalior|indore|jabalpur|ujjain'),
  ('Gujarat', 'ahmadabad|bhavnagar|gandhinagar|jamnagar'),
  ('Andaman and Nicobar', 'andaman|andaman and nicobar|port blair'),
  ('Uttar Pradesh', 'agra|allahabad|ghaziabad|meerut|prayagraj'),
  ('Outside India', 'abu dhabi|australia|bahrain|canada|colombo|doha|dubai|jeddah|kuala lumpur|kuwait|london|malaysia|muscat|oman|qatar|riyadh|saudi|saudi arabia|sharjah|singapore|sri lanka|srilanka|uae|uk|united arab emirates|united kingdom|united states|usa')
) v(state, names), lateral (select btrim(x) n from regexp_split_to_table(v.names, '\') x) z where n <> ''
on conflict (name) do nothing;
insert into public.city_states(name, state) values
  ('kk nagar','Tamil Nadu'),('k k nagar','Tamil Nadu'),('needamangalam','Tamil Nadu'),('malkipuram','Andhra Pradesh'),
  ('channai','Tamil Nadu'),('chinnai','Tamil Nadu'),('mudurai','Tamil Nadu'),('mathurai','Tamil Nadu'),('lalkudi','Tamil Nadu'),
  ('mayavaram','Tamil Nadu'),('rayapuram','Tamil Nadu'),('kulathur','Tamil Nadu'),('kodumur','Andhra Pradesh')
on conflict (name) do nothing;

-- The state a piece of text points to ("Guntur", "Anna Nagar, Chennai", "AP", "Hosur 635109"), or null.
-- Order: the whole text, then its comma parts from the last one back, then a PIN code, then single words
-- from the last one back (3 letters or more, so "ka" or "tn" inside a sentence counts for nothing).
create or replace function public.state_guess(p text) returns text
language plpgsql stable set search_path = public as $$
declare k text; r text;
begin
  k := lower(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[.()\[\]"'']', ' ', 'g'), '\s+', ' ', 'g')));
  if k = '' then return null; end if;
  with parts as (
    select k part, 0 ord
    union all
    select btrim(x), 1000 - o::int from regexp_split_to_table(k, '\s*[,/;|&-]\s*') with ordinality t(x, o)
    union all
    select btrim(x), 3000 - o::int from regexp_split_to_table(k, '[\s,/;|&-]+') with ordinality t(x, o) where length(btrim(x)) >= 3
  ),
  named as (select c.state, p.ord from parts p join public.city_states c on c.name = p.part where p.part <> ''),
  pin as (
    select case
      when m ~ '^6050[01]' then 'Puducherry'
      when m ~ '^6[0-4]' then 'Tamil Nadu'
      when m ~ '^50' then 'Telangana'
      when m ~ '^5[1-3]' then 'Andhra Pradesh'
      when m ~ '^(5[6-9])' then 'Karnataka'
      when m ~ '^6[7-9]' then 'Kerala'
      when m ~ '^4[0-4]' then 'Maharashtra'
      when m ~ '^11' then 'Delhi'
      when m ~ '^7[0-4]' then 'West Bengal'
      when m ~ '^3[6-9]' then 'Gujarat'
    end state, 2000 ord
    from (select r2[1] || r2[2] m from (select regexp_match(k, '(?:^|\D)([1-8]\d{2}) ?(\d{3})(?:\D|$)') r2) y) z where m is not null
  )
  select state into r from (select * from named union all select * from pin) a where state is not null order by ord limit 1;
  if r is not null then return r; end if;
  -- a near spelling of a known town ("dindukal" -> Dindigul, "vijaywada" -> Vijayawada): whole text or a
  -- comma part of 5 letters or more, same first letter, close enough (trigram similarity 0.5 or more)
  select b.state into r
    from (select btrim(x) part, o from regexp_split_to_table(k, '\s*[,/;|&-]\s*') with ordinality t(x, o)
          union all select k, 0) p
    cross join lateral (select cs.state, public.similarity(cs.name, p.part) sim from public.city_states cs
                         where length(cs.name) >= 5 and left(cs.name, 1) = left(p.part, 1) and cs.state <> 'Outside India'
                         order by 2 desc limit 1) b
   where length(p.part) >= 5 and b.sim >= 0.5
   order by (p.o = 0) desc, p.o desc, b.sim desc limit 1;
  return r;
end $$;

create or replace function public.leads_city_state() returns trigger
language plpgsql set search_path = public as $$
declare v text; ans text;
begin
  -- a form question with its own name ("your_city", "which_district_are_you_from?") fills an empty City;
  -- questions about the training ("can you attend in Mysuru...") are not the person's city
  if coalesce(btrim(new.city), '') = '' and jsonb_typeof(new.extra) = 'object'
     and (tg_op = 'INSERT' or new.extra is distinct from old.extra) then
    select btrim(e.value) into v from jsonb_each_text(new.extra) e
     where e.key ~* '(^|[_ ])(city|town|district|location|place|native|village)' and e.key !~* 'attend|can_you|venue|training|batch|class'
       and btrim(e.value) <> '' and length(btrim(e.value)) <= 80 limit 1;
    if v is not null then new.city := v; end if;
  end if;
  -- tidy the City: spaces, and CHENNAI / chennai -> Chennai (short codes such as "AP" stay as typed)
  if new.city is not null and (tg_op = 'INSERT' or new.city is distinct from old.city) then
    new.city := btrim(regexp_replace(new.city, '\s+', ' ', 'g'));
    if length(new.city) > 3 and (new.city = lower(new.city) or new.city = upper(new.city)) then new.city := initcap(new.city); end if;
  end if;

  if tg_op = 'UPDATE' and new.state is not distinct from old.state and new.city is not distinct from old.city
     and new.extra is not distinct from old.extra then
    return new;
  end if;
  if coalesce(btrim(new.state), '') <> '' and (tg_op = 'INSERT' or new.state is distinct from old.state) then
    -- typed by a person or sent by a source: tidy known spellings, keep anything else as typed
    new.state := coalesce(public.state_guess(new.state), left(initcap(btrim(new.state)), 40));
    return new;
  end if;
  if coalesce(btrim(new.state), '') <> '' and tg_op = 'UPDATE' and new.city is not distinct from old.city then
    return new;                                    -- only the form answers changed: keep the State
  end if;
  -- the form's own State answer, if it names a real state
  if jsonb_typeof(new.extra) = 'object' then
    select btrim(e.value) into ans from jsonb_each_text(new.extra) e
     where e.key ~* '(^|[_ ])(state|province)([_ ?]|$)' and btrim(e.value) <> '' limit 1;
  end if;
  -- a new lead or new form answers: the person's own State answer first; a City changed by hand: the City first
  if tg_op = 'INSERT' or new.extra is distinct from old.extra then
    v := coalesce(public.state_guess(ans), public.state_guess(new.city));
  else
    v := coalesce(public.state_guess(new.city), public.state_guess(ans));
  end if;
  if v is not null then new.state := v;
  elsif coalesce(btrim(new.state), '') = '' and ans is not null and lower(ans) !~ '^(india|indian|ind|na|nil|no|-)$' then
    new.state := left(initcap(ans), 40);
  end if;
  return new;
end $$;

drop trigger if exists leads_b_city_state on public.leads;
create trigger leads_b_city_state before insert or update of city, state, extra on public.leads
  for each row execute function public.leads_city_state();

-- Leads that already exist: State from the form's State answer, else from the City. Worked out first, then
-- written in one short step with the other triggers switched off, so "last updated" and everything else stays
-- as it was. (Run on 23 Dec 2026: 24,091 of 30,644 leads and contacts got a State.)
create temp table t_fill as
  select l.id,
    coalesce(public.state_guess((select btrim(e.value) from jsonb_each_text(case when jsonb_typeof(l.extra) = 'object' then l.extra else '{}'::jsonb end) e
                           where e.key ~* '(^|[_ ])(state|province)([_ ?]|$)' and btrim(e.value) <> '' limit 1)),
             public.state_guess(l.city)) st
  from public.leads l where coalesce(btrim(l.state), '') = '';
begin;
alter table public.leads disable trigger user;
update public.leads l set state = f.st from t_fill f where f.id = l.id and f.st is not null and coalesce(btrim(l.state), '') = '';
alter table public.leads enable trigger user;
commit;

-- ---------------------------------------------------------------------------------------------------------------
-- The answer to "Where do you live?" on WhatsApp (29 Dec 2026: "Send payment link" had been filed as a town).
-- These four functions can be run alone; the parts above do not have to be repeated.
-- ---------------------------------------------------------------------------------------------------------------
-- Is this text just a state ("Tamil Nadu", "AP", "karnataka state", "Karnatka"), not a town?
create or replace function public.place_is_state(p text) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from public.city_states cs
    where cs.name = btrim(regexp_replace(lower(coalesce(p, '')), '(^|\s)state(\s|$)', ' ', 'g'))
      and (replace(cs.name, ' ', '') = replace(lower(cs.state), ' ', '') or cs.name in ('ap','a p','tn','t n','ts','tg','ka','kl','mh','wb','uk','usa','uae',
        'andhra','andra','tamil','tamilnad','tamizhnadu','telengana','telungana','telugana','telanagana','telagana','karnatak','maharastra','orissa',
        'andhrapradesh','andrapradesh','andra pradesh','tamil nadu india','தமிழ்நாடு','தமிழ் நாடு','ఆంధ్రప్రదేశ్','ఆంధ్ర ప్రదేశ్','తెలంగాణ','ಕರ್ನಾಟಕ','കേരളം')))
    -- "Karnatka", "Maharashtara", "Tamil Naadu", "Gujrat": written wrongly, about as long as the right name, and no town we know
    or (length(btrim(p)) between 6 and 20
        and exists (select 1 from regexp_replace(lower(p), '\mstate\M|\s', '', 'g') n,
                      unnest('{tamilnadu,andhrapradesh,telangana,karnataka,kerala,maharashtra,puducherry,gujarat,rajasthan,uttarpradesh,madhyapradesh,westbengal,odisha,chhattisgarh,jharkhand,uttarakhand,himachalpradesh,haryana,punjab}'::text[]) s
                     where length(n) >= 6 and left(n, 1) = left(s, 1) and abs(length(n) - length(s)) <= 2 and public.similarity(n, s) >= 0.5)
        and not exists (select 1 from public.city_states cs where cs.name = lower(btrim(p))))
$$;

-- Is this word a slip of a town we know: about the same length and at least half alike ("Hydrabad"), or the town with an ending ("Salemla")?
-- Not a first name: "Srinivas" is not Srinivaspur, "Ramesh" not Rameswaram.
create or replace function public.place_alike(p text) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from public.city_states cs where length(p) >= 5 and left(cs.name, 1) = left(p, 1)
    and ((abs(length(cs.name) - length(p)) <= 1 and public.similarity(cs.name, p) >= case when length(p) = 5 then 0.6 else 0.5 end)
      or (length(cs.name) >= 4 and left(p, length(cs.name)) = cs.name and substr(p, length(cs.name) + 1) in ('la','le','lo','il','yil','alli','nalli','dalli','யில்','ில்','లో','ನಲ್ಲಿ','ಲ್ಲಿ','ಯಲ್ಲಿ','में'))))
$$;
revoke all on function public.place_alike(text) from public, anon, authenticated;
grant execute on function public.place_alike(text) to service_role;

-- What place a chat reply names, as {"city": …, "state": …}, or null when it is not an answer to "where do you live?".
-- Reads only. Strict on purpose: what it accepts is filed away as "answered" (whatsapp-webhook, auto_answer), so a tap on
-- "Send payment link", a question or "tell me in Kannada" must never pass as a town. What it refuses is not lost: it is
-- handled like any other message, and the team reads it.
create or replace function public.place_read(p_text text, p_name text default '') returns jsonb
language plpgsql stable set search_path = public as $$
declare
  own text[]; t text; k text; s text; w text; part text; c text; st text; town text; one text; other text; nst text; names text[]; prev text; found text;
  odd int := 0; places int := 0; explicit boolean := false; pin boolean; cut boolean; named boolean := false;
  -- about something else: the training, money, a call, a question, a wish, a language, work, time
  topic constant text := '\m(training|trainings|traning|trainer|course|courses|class|classes|batch|batches|banch|seat|seats|reserve|book|booking|join|joining|joint|attend|register\w*|registration|'
    || 'fee|fees|price|rate|cost|amount|money|rs(?! ?puram)|rupees|discount|emi|offer|free|pay|paid|payment|link|qr|code|scan|loan|gold|jewel\w*|certificate|certificates|exam|syllabus|appraisal|audit|'
    || 'call|calling|contact|number|phone|mobile|whatsapp|message|msg|address|adress|adres|addres|location|loction|venue|office|center|centre|institute|google|map|maps|video|photo|'
    || 'detail|details|info|information|date|dates|timing|timings|time|duration|days|day|month|week|year|years|today|tomorrow|tommorow|tommarow|morning|afternoon|evening|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday|'
    || 'what|when|which|where|why|how|who|whether|any|available|possible|if|or not|interested|intrested|interest|want|wanted|need|needed|prefer|require|required|looking|send|share|tell|give|help|inform|explain|speak|talk|translate|reply|'
    || 'auditor|appraiser|apprizer|jeweller|goldsmith|banker|manager|student|farmer|driver|teacher|engineer|officer|owner|shop|company|bank|finance|muthoot|iifl|sbi|hdfc|icici|axis|hostel|home|house|room|rent|rented|abroad|gulf|job|jobs|work|salary|vacancy|placement|business|age|limit|limt|qualification|eligibility|experience|language|telugu|hindi|english|malayalam|marathi|urdu|bengali|bangali|punjabi|gujarath?i|odia|oriya|assamese|bhojpuri|mar[vw]adi|kashmiri|konkani|tulu|'
    || 'not|dont|don''t|cannot|can|cant|will|would|should|could|busy|later|cancel|stop|wrong|sorry|thank|thanks|thankyou|next|soon|'
    || 'kya|kab|kaha|kahan|kitna|kitne|chahiye|bolo|batao|bataye|bhejo|bhejiye|karna|karo|'
    || 'ennadhu|enna|eppo|epo|enga(?! oo?ru?\M)|enge|evlo|evalo|evvalavu|venum|vendum|sollu|sollunga|solunga|pesunga|panunga|'
    || 'enti|em|ela|entha|enta|eppudu|ekkada|cheppu|cheppandi|chepandi|pampandi|kavala|unte|unda|undha|untunda|leda|ledha|ledu|vasthanu|vastha|'
    || 'yenu|enu|yaava|yava|yavaga|yelli|elli|estu|eshtu|beku|heli|helu|dalli|kalisi|ideya|idiya|'
    || 'january|jan|february|feb|march|april|june|july|august|aug|september|sept|october|oct|november|nov|december|dec|\d+k|\d+ ?(am|pm|kms?|lakhs?|hours?|hrs?|persons?|members?)|'
    || 'branch|branches|programs?|programme|workshops?|seminar|sessions?|event|schedule|slots?|start|starts|started|starting|conduct\w*|happen\w*|confirm\w*|complet\w*|finish\w*|online|offline|centers|centres|'
    || 'food|hotel|accommodation|accomodation|distance|far|nearest(?! (town|city|place|village|district))|reach|reached|reaching|visit|(come|comes|coming|came)(?! from)|going|change|shift|msme|ggf|govt|government|goverment|recruitment|vacancies|charge|charges|total|'
    || 'person|persons|people|anywhere|everywhere|other|another|also|too|trip|myself(?!.*\mfrom\M)|maker|wife|tutor|delivery|full|'
    || 'y?ek+a?da|y?ep+u?du|yenth?a|yela|yemi|yenti|v?undh?(i|aa?)|v?untund[ai]|ledaa|leva|kuda|kooda|ka+va+la|kaava+li|kavaa+li|pettandi|jarug\w*|ra+val[ai]|vasth?(a|e|anu)|avu(nu|th?und[ai])|vaddu|oddu|ka+dh?u|ralenu|dooram|duram|vallaki|y?evaru|y?enduku|nerchuk\w*|chudandi|ekkuva|thakkuva|'
    || 'y?ep+a?di|y?ep+[ao]|y?ep+[ao](th|dh)u|yev(a|va)?lo|y?ev(a|va)?la?vu|yenga(?! oo?ru?\M)|y?engay?e|y?engey|engu|yenna|y?ethanai?|iruk+a+|iruk+u|iruk+uma|irka|venuma|venda+m?|varuma|varanum\w*|varalama|varamudiy\w*|varuven|varen|varala|mudiy\w+|kidaik+\w+|nadak+\w+|theriy\w+|poganum|pa+r?kalam|yaa?ru?|illa|illai|illaya|fulla|'
    || 'yaa?vaga?|y?ellide|y?esh?tu|hegey?|yen|yake|ya+v?udu|ide|idhe|idya|idhya|idiyaa|iddiya|beda|illaa|a+gut+a|bekagide|bar[ae]?beku|baru?th?(ini|ene)|got+il+a|gothilla|hel(ri|tira)|ho+w?u?da|dooru|mathra|matra|'
    || 'undoo?|undu|undakumo|varumo|evide\w*|eppol|eppozha\w*|y?ethra\w*|engane\w*|enthu|enthanu|kittum\w*|nalkumo|venam|aano|parayu|parayamo|ariy(illa|umo)|varunnu|pattumo|pattilla|vachu|'
    || 'hoga|hogi|na+hin?|nhi|milega|milegi|kidhar|kitni|kaise|kyun?|kaun\w*|konsa|chaiye|aana|a+unga|bataiye|bata do|dijiye|theek|thik|ach+a|kuthe|kadhi|kiti|pahije|hoil|hoel|yenar|paisa|paise|hobe|kobe|kothay|kyare|kyan)\M|^(you|u(?! ?p\M)|your|ur (from|in))\M|^no\M(?! ?\d)|^(jai|jay)\M(?! nagar)|\S (ok|okay|okk)$'
    || '|^(my )?name\M(?!.*\m(place|city|town|village|district|native|from|state)\M)';
  -- small words around a place in English and the four languages ("naan Salem la irukken", "nenu Guntur lo untanu", "main Pune se hoon")
  filler constant text := '^(i|we|am|im|the|a|of|to|from|in|at|on|my|me|our|here|near|and|sir|mam|madam|maam|ma''am|ji|bro|anna|akka|andi|garu|amma|yes|ya|yeah|ok|okay|okk|please|pls|plz|only|now|right|sure|fine|currently|present|presently|living|live|lives|staying|stay|stays|residing|'
    || 'naan|nan|naa|la|le|il|irukken|iruken|irukkiren|irukiren|irukkom|irundhu|irunthu|enga|oor|ooru|ur|nenu|lo|nundi|nunchi|maa|ma|di|untanu|vuntanu|untunnanu|unnanu|untam|vuntam|nanu|naanu|namma|nam|alli|inda|iddini|iddene|iddeve|irodu|irtini|'
    || 'main|mai|mein|men|hum|se|ka|ki|ke|hu|hun|hoon|hai|hain|rehta|rehti|rehte|rahta|rahti|rahte|'
    || 'or|by|is|its|iam|i''m|frm|form|fom|come|native|hometown|belong|belongs|basically|originally|resident|residence|settled|settle|shifted|moved|working|located|nearby|close|around|itself|greater|central|region|outskirts|corporation|municipality|cantonment|cantt|suburbs?|block|zone|panchayat|jn|'
    || 'than|tha|thaan|dhan|dhaan|dhanga|thaanga|nga|pa|da|en|engal|engaluku|irukkum|naanga|nanga|naanum|naangal|sontha|sondha|iruk+an|iruk+r?om|iruk+irom|iruk+eng|vasik+iren|pakkam|pakkathula|pakathula|arugil|aruge|kitta|ma+vattam|gramam|ir?undhu|erunthu|lerun(th|dh)u|'
    || 'ne|ey|ye|memu|mana|v?(u|oo)ru|unna|unnam|unnamu|v?unnanu|vunnam|unta|vunta|v?untamu|v?untunnan?u?|untunnam|dh?agg?ara|daggar|dh?agg?arlo|pakkana|nuchi|zilla|jilla|jila|zila|gari|'
    || 'nanna|nalli|n?inda|dinda|idini|iddivi|iruvudu|vasa|vaasa|hattira|hathira|hath?ra|pakka|jille|davaru|navaru|avru|ri|nam+a?du|nandh?u|njan|njaan|ente|veedu?|naadu|nadu|sthalam|aanu|ann?u|aan|ninnum?|aduthu?|thamas\w*|yil|'
    || 'me|mi|mera|mere|meri|wala|wale|wali|gaon|gaa?v|gav|shahar|paas|pas|pass|na[jz]dik|ghar|bhai|haan?|jilha|madhe|madhye|mdhe|madhun|ja[vw]al|yethe|yethun|cha|chi|che|rehne|rahne|rahto|rahato|rhta|rhti|raha|rahi|bol|aahe|ahe|'
    || 'நான்|நாங்கள்|என்|எங்கள்|நம்ம|சொந்த|ஊர்|மாவட்டம்|அருகில்|பக்கம்|பக்கத்தில்|தான்|சார்|மேடம்|ஐயா|அண்ணா|நன்றி|வணக்கம்|டவுன்|சிட்டி|நகரம்|மாநகர்|தாலுகா|வட்டம்|தமிழகம்|இந்தியா|இருக்கிறேன்|'
    || 'నేను|మేము|మా|మాది|ఊరు|లో|లోని|నుంచి|నుండి|దగ్గర|జిల్లా|సార్|అండి|మేడమ్|మేడం|నమస్తే|నమస్కారం|సిటీ|టౌన్|పట్టణం|నగరం|మండలం|రాష్ట్రం|ఆంధ్ర|ఏపీ|ఉంటాను|ఉంటున్నాను|ఉన్నాను|'
    || 'ನಾನು|ನಮ್ಮ|ನನ್ನ|ನಮ್ಮದು|ನಂದು|ಊರು|ಜಿಲ್ಲೆ|ತಾಲೂಕು|ತಾಲ್ಲೂಕು|ಹತ್ತಿರ|ನಲ್ಲಿ|ಅಲ್ಲಿ|ಇಂದ|ಸರ್|ಮೇಡಂ|ಮೇಡಮ್|ನಮಸ್ಕಾರ|ನಮಸ್ತೆ|ನಗರ|ಸಿಟಿ|ಟೌನ್|ರಾಜ್ಯ|ಗ್ರಾಮಾಂತರ|'
    || 'मैं|मेरा|मी|से|में|मे|हूं|हूँ|है|रहता|रहती|राहतो|जिला|जिल्हा|शहर|जी|सर|नमस्ते|महाराष्ट्र|भारत|ഞാൻ|ആണ്|ജില്ല|സർ|കേരള)$';
  -- words that belong to an address
  local constant text := '^(village|villge|vill|town|city|district|districts|dist|distt|dt|taluk|taluka|tq|tk|mandal|mandalam|tehsil|taluq|rural|urban|state|india|post|po|ps|nagar|colony|layout|street|st|road|rd|cross|main|circle|area|side|east|west|north|south|new|old|upper|lower|via|at|near|tal|tah|jilla|zilla|block|pin|pincode|code|ncr|coastal)$';
  -- how names of places end here; at least five letters
  -- the sure ones among them, for a single word nobody knows ("Krishnapuram", "Kondapalli"); "Vivaram", "Mayur", "Anganwadi" are none
  sure constant text := '^\S{5,}padu$|^\S{3,}(ampatti|ilpatti|pura|puram|palli|pally|palle|palayam|palya|palem|halli|hally|nagar|abad|patnam|pattinam|pattanam|kulam|kurichi|gudem|samudram|mangalam|pettai|kottai|cheruvu|புரம்|பட்டி|பாளையம்|நகர்|குளம்|கோட்டை|பேட்டை|పురం|పల్లి|పేట|పాలెం|నగర్|గూడెం|ಪುರ|ಹಳ್ಳಿ|ನಗರ|पुर|नगर|गांव|गाँव|गढ़)$';
  ending constant text := '^\S{2,}(pur|pura|puram|puri|poor|patti|palli|pally|palle|palayam|palaya|palya|kulam|kottai|kottah|kota|kote|kudi|gudi|nagar|nagara|nagaram|halli|hally|[^aeio]ur|[^aeio]uru|[^aeio]oor|[^aeio]ooru|abad|garh|gaon|gaum|wadi|vadi|wada|vada|guda|gudem|gudam|gudda|pet|peta|petta|pettai|padu|cheri|chery|konda|giri|varam|palem|cherla|malai|patnam|pattinam|pattanam|mangalam|kere|gere|durga|kurichi|kovil|koil|ganj|lanka|samudram|kuppam|pakkam|bakkam|valasa|ladinne|மங்கலம்|புரம்|பட்டி|பாளையம்|நகர்|குடி|குளம்|கோட்டை|பேட்டை|ூர்|ఊరు|ూరు|పురం|పల్లి|పేట|పాలెం|నగర్|గూడెం|ಪುರ|ಹಳ್ಳಿ|ನಗರ|ೂರು|ಕೆರೆ|ಗೆರೆ|पुर|नगर|गांव|गाँव|बाद|गढ़|वाडी)$';
  lookalike constant text := '^((aadh?i|adh?i|som+a?|mangala?|b+h?ud+h?a?|gur+u?|be+sth?a?|la(k|x)s?h?mi|s+h?u[kr]+h?r?a|s+h?[ae]ni)va+ram|v[aeiy]varam|vach+h?e?varam|parivaram|kalavaram|swayamvaram|sh?i[vw]aram|s+a+p+adu|\w*(ishta|ista|kashta|kasta|avasara|bhaya)padu|chepp?adu|pampp?adu|'
    || '(may|ank|nup|noop|thak|kap|ma[nz]+|ma[jz]d|manj|mans|gh?af|z?ah|sh?ak|sab|arth|occ|incc?|murm|sulph|conc|[jz]ar|h[auo][jz]|dast|kohin|kohino|baha+d|majb|mash+h?|kas|bharp|sind|khaj|mas+r|tah)(oo|u)r|in+door|out+door|backdoor|carpet|trumpet|puppet|'
    || 'ap+uram|an(da|tha)puram|dh?an+ya[vw]+ada|(enth?|endh?|eng|ung|nam+|nim+|sonth?|sondh?|y?ev+|ya+v+|pakkath?|adut+h?|veliy|nalug|mugg|aidug|k(oo|u)th?|pallet?t?|ver|verev|snehith|mith?r)(oo|u)ru?|sadh?guru|koduku|(maha|maa|ma)nagaram|'
    || '(anga?n|bal|balu|samaj|mar)a?[vw]adi|(bhoj|mani|vaiya)puri|zindabad|manap+uram|bahe?a?rgaon|sabarimalai|'
    || 'annamalai|el+umalai|ezhumalai|pazhamalai|seshagiri|vedagiri|yadagiri|arunagiri|(kanaka|naga|sri)durga|'
    || 'srinivas(an|ulu)|kalyani|madhuri|mohana|nagaraj|narayanan|nirmala|ponnu(ku)?|prakasha?m?|ramesh?wari|sathyam?|satyaveni|siva(gami|kami|ganesh)|sriranga|hasan|hyderali|saleem|salim|munna|avinash|bhavana|bhupal|chandrappa|chin+asam[iy]|chin+amani|chin+[au]|chenna|jangam|dharmavathi|thangamani|'
    || 'varala|coa?ching|station|kattayam|karunga|ka+va+li|meeru|chey+(i|ali|anu|andi)|channagid\w*|bangaru|bangaram|வெளியூர்|ಯಾವೂರು|ನಮ್ಮೂರು|ಐನೂರು|ಮುನ್ನೂರು|పల్లెటూరు|పొరుగూరు|जिंदाबाद|बर्बाद)$';
  -- after "I am from …", or beside a state ("Kerala police", "Tamilnad mercantile"): no place either
  noplace constant text := '^(face ?book|insta|instagram|youtube|google|internet|advertisement|others?|another|same|this|that|here|there|small|remote|outside|outstation|outskirts|foreign|abroad|different|'
      || 'army|navy|military|police|railways?|govt|government|goverment|private|public|company|office|school|college|university|hospital|temple|church|mosque|hotel|lodge|hostel|apartments?|flats?|quarters?|rented|family|friends?|reference|side|place|'
      || 'maker|wife|tutor|tuition|delivery|visit|made|food|alone|joint|poor|middle|agriculture|business|sales|software|commerce|science|medical|pharma\w*|textiles?|insurance|marketing|media|press|function|life|speaker|indian|'
      || 'bajaj|canara|tanishq|malabar|joyalukkas|reliance|tata|titan|infosys|kotak|federal|rupeek|manap+uram|kosamattam|mercantile|students?|gramin|grameena?|velai|jewell?\w*|bank\w*)$';
begin
  -- a button of our messages, or what people type instead ("Send payment link", "Call me back", "Not interested"), is never a place
  if public.wa_reply_action(p_text) is not null or p_text ~ '[\u061F\u2049\u203D\u2753\u2754]' then return null; end if;
  t := regexp_replace(normalize(coalesce(p_text, ''), NFKC), '[\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g');   -- marks nobody sees
  t := regexp_replace(regexp_replace(t, '\mA/P\M', 'At post', 'gi'), '[\u2190-\u2BFF\uFE00-\uFE0F\U0001F000-\U0001FAFF]+', ' ', 'g');
  t := btrim(regexp_replace(regexp_replace(t, '\s*[\r\n]+\s*', ', ', 'g'), '\s+', ' ', 'g'), ' ,.;:!-_*"''');
  if t = '' or length(t) > 80 or t ~ '[?？]' or t ~ '\d{7}' or t ~* '(https?://|www\.|@)' or t ~ '(^|\D)[1-8]\d{2} ?000(\D|$)' then return null; end if;
  pin := t ~ '(^|\D)[1-8]\d{2} ?\d{3}(\D|$)';
  if pin and t ~* '\m(paid|pay|payment|sent|rs(?! ?puram)|rupees|amount|fees?|otp|ref|reference|utr|txn|transaction|upi|id|balance|advance|total|loan|emi|lakhs?|order|token|bill|reg|regn|registration|roll|account|acc|policy|ifsc|(?<!pin ?)code)\M' then return null; end if;
  if pin and t !~ '[^\d\s()+-]' and length(regexp_replace(t, '\D', '', 'g')) <> 6 then return null; end if;   -- "638 510 0000" is a phone number
  if not pin and t ~ '^\d{1,2}([ .):-]|$)' then return null; end if;   -- "2", "5 Mumbai": a choice from one of our lists
  -- "Hi sir, …", "I am from …", "my native place is …", "city: …"
  t := regexp_replace(t, '^((hi|hii|hello|hai|dear|sir|madam|mam|ma''am|yes|ok|good (morning|afternoon|evening)|vanakkam|namaste|namaskaram|namaskara)[ ,!.]+)+', '', 'i');
  t := regexp_replace(regexp_replace(t, '^(my )?name\s*[:=-]\s*[^,]+,\s*', '', 'i'), '\mdelhi ncr\M', 'Delhi', 'gi');   -- "Name: Palani, Place: Salem"
  s := regexp_replace(t, '^((i|we)\s+(live|stay|reside|am living|am staying|am residing|living|staying)\s+(in|at|near)|((i am|i''m|im|iam|am|we are)\s+)?(living|staying|residing|located|settled)\s+(in|at|near)|(i am|i''m|im|iam|am|we are)\s+(coming\s+)?from|coming from|'
    || '((my|our)\s+)?(home|native|hometown|home town|native place|native village|living place)(\s+(place|town|village|is|at|in))*\s*[:=-]?)\s+', '', 'i');
  if s <> t then explicit := t !~* '^((my|our)\s+)?home\s+(?!(place|town|village|is|at|in)\M)'; t := s; end if;
  t := regexp_replace(t, '^((i am|i''m|im|iam|am|we are)\s+)?(from|in|at)\s+', '', 'i');
  t := regexp_replace(t, '^(((my|our)\s+)?(city|town|place|district|village|area)(\s+name)?(\s+is\s+|\s*[:=-]\s*|\s+)|((my|our)\s+)?(location|address|adress)(\s+is\s+|\s*[:=-]\s*)|(my|our)\s+(location|address|adress)\s+)', '', 'i');
  t := regexp_replace(regexp_replace(t, '\mth?am[iy](l|zh)\s*na+d+h?u?\M', 'Tamil Nadu', 'gi'), '\ma+ndh?a?ra\s*pra\w+\M', 'Andhra Pradesh', 'gi');   -- "Tamil Naadu", "Andhara Pradesh"
  t := regexp_replace(t, '^(maa?dh?i|naa?dh?i|nam+a?du|nandh?u|na|na uru|na ooru|எங்க ஊர்|ippo|ippothu|ippudu|prasth?uth?am|abhi)\s+', '', 'i');   -- "maadi Guntur", "nandu Mysore": ours / mine is …, now
  t := regexp_replace(t, '(\s(ir?un(th|dh|t|d)u|l?erun(th|dh)u|nun(ch|d)i|nuchi|n?inda|ninnum?))\s+(varr?en|varr?om|pes\w+|vasth?\w+|matlad\w+|baru?th?\w+|mathad\w+|varunnu)$', '\1', 'i');   -- "Salem la irundhu varen": I come from …
  t := btrim(regexp_replace(t, '(\s+place|([ ,.]+(sir|madam|mam|ma''am|ji|anna|akka|bro|andi|thank you( so much| very much)?|thankyou|thanks))+)$', '', 'i'), ' ,.;:!-_');
  -- "Renigunta AP", "Atmakur TS": in capitals after any word ("whats ap" is none), in small letters after a town we know
  s := lower(substring(t from '(?i)^(.*\S)[\s(-]+(?:ap|tn|ts|tg|mh|kl)\)?$'));
  if (s is not null or t ~ '[a-z]{3}[\s(-]+KA\)?$') and (t ~ '[^\s,(-]{4,}[\s(-]+(AP|TN|TS|TG|MH|KL)\)?$' or t ~ '[a-z]{3}[\s(-]+KA\)?$' or exists (select 1 from public.city_states cs where cs.name = s)) then
    t := regexp_replace(t, '[\s(-]+(\S\S)\)?$', ', \1');
  end if;
  -- "A.P." = AP, "U.A.E" = UAE; "K.K. Nagar" = K K Nagar, "Dt.Salem" = Dt Salem; any other dot stands between two parts ("Chennai. Tamilnadu")
  t := regexp_replace(t, '(?<![[:alnum:].])([[:alpha:]])\.\s?([[:alpha:]])(\.\s?([[:alpha:]]))?(?![[:alnum:]])(?!\.?\s*[[:alpha:]])', '\1\2\4', 'g');
  t := regexp_replace(t, '(?<![[:alnum:]])([[:alpha:]]{1,2})\.\s*(?=[[:alpha:]])', '\1 ', 'g');
  t := regexp_replace(t, '\s+((city|town|place|native|village|vill|taluk|taluka|tq|tk|mandal|dist|distt|district|dt|state|pin ?code|pin)\s*[:=])', ', \1', 'gi');   -- "Place: Chennai State: Tamilnadu"
  k := btrim(regexp_replace(lower(t), '[][\s,.;:!()/&|_*#+=<>~`"“”‘’–—-]+', ' ', 'g'));
  if k = '' then return null; end if;
  -- "It's Chennai": only when a known place follows
  s := regexp_replace(k, '^(it''s|it s|its|it is)\s+', '');
  if s <> k and exists (select 1 from public.city_states cs where s = cs.name or s like cs.name || ' %' and length(cs.name) >= 5) then k := s; t := regexp_replace(t, '^(it[''’]?s|it is)\s+', '', 'i'); end if;
  if not pin and k ~ ('(^|\s)(எங்கே|எங்க|எங்கு|எப்போது|எப்போ|எப்ப|எப்படி|எவ்வளவு|எத்தனை|என்ன|கட்டணம்|பீஸ்|பயிற்சி|முகவரி|வேண்டும்|வேண்டாம்|வேணும்|இல்லை|உண்டா|'
     || 'ఎక్కడ|ఎప్పుడు|ఎంత|ఎలా|ఏమి|ఏంటి|ఫీజు|అడ్రస్|చిరునామా|ట్రైనింగ్|శిక్షణ|కోర్సు|బ్యాచ్|వివరాలు|డీటెయిల్స్|కావాలి|వద్దు|ఉందా|లేదా|లేదు|'
     || 'ಎಲ್ಲಿ|ಯಾವಾಗ|ಎಷ್ಟು|ಹೇಗೆ|ಏನು|ಶುಲ್ಕ|ಫೀಸ್|ತರಬೇತಿ|ವಿಳಾಸ|ವಿವರ|ಬೇಕು|ಬೇಡ|ಇಲ್ಲ|ಇದೆಯಾ|എവിടെ|എപ്പോൾ|എത്ര|എന്താ|ഫീസ്|വേണം|വേണ്ട|ഇല്ല|'
     || 'कहां|कहाँ|कब|कितना|कितनी|कैसे|क्या|फीस|पता|चाहिए|नहीं|कुठे|कधी|किती|काय|पाहिजे|नाही|ಜೈ|జై|जय)(\s|$)') then return null; end if;
  if (not pin and (k ~ '^(is|are|was|do|does|did|has|have|it|its|this|that|there)\M' or k ~ topic)) or k ~ '\mth?am+i+(l|zh)+(?!(l|zh|a)* ?n[ade])' or k ~ '(^|\s)(தமிழ்(?! ?நாடு)|తెలుగు|ಕನ್ನಡ|हिंदी|हिन्दी|मराठी|മലയാളം)' or (k ~ '\mkannada\M' and k !~ '\m(dakshina|uttara|north|south) kannada\M') or (k ~ '\S kavali\M' and k !~ '\m(nellore|district|dist|dt) kavali\M') then return null; end if;
  -- "My name is Ravi from Chennai"
  t := regexp_replace(t, '^(my name is|myself|i am|i''m|iam|im|name)[ :-]+(\S+ ){1,6}from +', '', 'i');
  k := btrim(regexp_replace(lower(t), '[][\s,.;:!()/&|_*#+=<>~`"“”‘’–—-]+', ' ', 'g'));

  own := array(select n from regexp_split_to_table(lower(coalesce(p_name, '')), '[^[:alpha:]]+') n where length(n) >= 3);
  if not exists (select 1 from regexp_split_to_table(k, '\s+') x where length(x) > 1 and x !~ filler and x !~ '^\d+$' and x <> all(own))
     and ((select count(*) from regexp_split_to_table(k, '\s+') x where x = any(own)) > 1 or (k ~ '^(i am|iam|i m|i''m|im|am|nenu|naan|nan|naanu|nanu|main) ' and exists (select 1 from regexp_split_to_table(k, '\s+') x where x = any(own)))) then return null; end if;

  -- "Chennaila irukken", "Vijayawadalo untanu", "Thrissuril", "சென்னையில்": "in" written together with a town we know
  foreach w in array regexp_split_to_array(k, ' ') loop
    s := substring(w from '^(\S{4,}?)(?:la|le|lo|il|yil|n?alli|dalli|யில்|ில்|லில்|లో|ನಲ್ಲಿ|ಯಲ್ಲಿ|ದಲ್ಲಿ|ಲ್ಲಿ|में)$');
    if s is not null and exists (select 1 from public.city_states cs where cs.name = s) and not exists (select 1 from public.city_states cs where cs.name = w) then
      t := replace(lower(t), w, s); k := replace(k, w, s); end if;
  end loop;

  st := public.state_guess(t);
  if st is not null and not pin and k !~ '\m(district|dist|distt|dt|jilla|zilla|taluk|taluka|taluq|mandal)\M' and not exists (select 1 from public.city_states cs where (' ' || k || ' ') like ('% ' || cs.name || ' %'))
     and not exists (select 1 from regexp_split_to_table(lower(t), '\s*[,/;|&-]\s*') p where btrim(p, ' .0123456789') !~ lookalike and public.place_alike(btrim(p, ' .0123456789'))) then st := null; end if;
  -- known places inside the text: the longest one is the town, names of states count only as the state
  select array_agg(cs.name order by length(cs.name) desc) into names from public.city_states cs where (' ' || k || ' ') like ('% ' || cs.name || ' %') and length(cs.name) >= 3;
  select x into town from unnest(names) x where not public.place_is_state(x) order by (x = any(own)), position('from ' || x in k) > 0 desc, length(x) desc limit 1;   -- "Kalyan, Hyderabad" from Kalyan: Hyderabad
  if town is not null and town <> k and not pin and k ~ '^([a-hj-z] \S+|\S+ [a-z])$' then return null; end if;
  -- "Naan Anna Nagar la irukken": a place of two words counts with its own state, unless they name one themselves
  if town is not null and (st is null or (town like '% %' and t !~ ',' and not exists (select 1 from unnest(names) x where public.place_is_state(x)))) then
    select cs.state into st from public.city_states cs where cs.name = town limit 1;
  end if;
  if st is null and town is null then   -- "Main Uttar Pradesh se hu"
    select cs.state into st from public.city_states cs where cs.name = any(coalesce(names, '{}')) and public.place_is_state(cs.name) limit 1;
  end if;
  -- a state they name themselves
  select public.state_guess(x) into nst from (select unnest(names) x union all select regexp_split_to_table(t, '\s*(,|/|;|\||\s-|-\s|\.|\s+and\s+|\s+or\s+)\s*')) y
    where public.place_is_state(x) order by public.state_guess(x) = st desc limit 1;
  -- "Chennai 2027", "Chennai 15000", "Chennai 10.30", "Mumbai 9/1/2027", "Chennai 6 to 9", "Mumbai on 9"; two towns in two states: "Hyderabad or Vijayawada", "Chennai/Bangalore", "Bangalore to Chennai", "Chennai Bangalore", or three with commas
  if town is not null and not pin and ((t ~* '\sto\s' and k !~ '\m(from|native|shifted|moved)\M' and (select count(*) from unnest(names) x where not public.place_is_state(x) and position(x in town) = 0) > 0) or (t !~ ',' and t ~* '(^|\D)\d{4,5}(\D|$)|\d\s*([./:–-]|to)\s*\d|\m(on|at|by)\s+\d')
     or (k !~ '\m(near|native|living|working|staying|from)\M' and (select count(*) from unnest(names) x where not public.place_is_state(x) and x <> all(own) and position(x in town) = 0
          and not exists (select 1 from public.city_states a join public.city_states b on a.state = b.state where a.name = x and b.name = town)) >= case when t ~* '\s(or|and|to|instead of)\s|[/&]' or t !~ '[,;|.–-]' then 1 else 2 end)) then return null; end if;
  -- the words that are neither a known place, part of the person's name, an address word nor a small word
  s := ' ' || k || ' ';
  foreach w in array coalesce(names, '{}') loop if w like '% %' then s := replace(s, ' ' || w || ' ', ' '); places := places + 1; end if; end loop;
  if exists (select 1 from public.city_states cs where cs.name = k) then places := places + 1; s := ''; end if;   -- "KA", "AP", "Anna Nagar"
  foreach w in array regexp_split_to_array(btrim(s), '\s+') loop
    continue when w = '' or w ~ '^\d+$' or length(w) = 1 or w ~ filler or w ~ local;
    -- the town's own state, short or misspelt: "Lucknow UP", "Jaipur Raj", "Mandya Karnatka", "Thrissur Kerela"
    continue when town is not null and st is not null and (w ~ '^(up|mp|hp|cg|uk|jh|jk|hr|pb|rj|gj|od|br|dl|ga|py|pardesh|utt?h?[ae]r|gujrath|orr?iss?a|th?ami(l|zh)+\w*)$' or (length(w) >= 3 and left(lower(st), length(w)) = w)
      or exists (select 1 from unnest(string_to_array(lower(st), ' ') || replace(lower(st), ' ', '')) n where left(n, 1) = left(w, 1) and public.similarity(n, w) >= 0.39));
    if w = any(coalesce(names, '{}')) or exists (select 1 from public.city_states cs where cs.name = w) then places := places + 1;
    elsif exists (select 1 from regexp_split_to_table(lower(coalesce(p_name, '')), '[^[:alpha:]]+') n where n = w and length(n) >= 3) then continue;
    elsif length(w) >= 5 and w ~ ending and w !~ lookalike then places := places + 1; one := w;
    else odd := odd + 1; one := w; end if;
  end loop;

  -- nothing but the person's own name ("Vemulapalli"), or a short word that only resembles a town ("Durga" – Durgi)
  if names is null and nst is null and not pin and (places + odd = 0 or k ~ '\s(nagar|nagara|colony|layout|street|road)$' or (length(one) = 5 and st is not null and not exists (select 1 from public.city_states cs where public.similarity(cs.name, one) >= 0.6))) then return null; end if;

  if town is null and one ~ noplace then return null; end if;

  if st is null then
    -- a place we don't know: one word that ends like a place, or one word after "I live in …"
    if places + odd <> 1 or one is null or length(one) < 4 or not (explicit or (places = 1 and length(one) >= 7 and one ~ sure)) then return null; end if;
    return jsonb_build_object('city', initcap(one), 'state', null);
  end if;
  -- a sentence around a place is no answer; one odd word is fine ("Vijayawada benz circle", "Ravi Salem"), more only with a PIN code
  if odd > 0 and not pin and not explicit and t !~ '[,;/|]|\s[–-]|[–-]\s|\.\s' and coalesce(position('from ' || town in k), 0) = 0
     and (town is not null or (names is not null and one ~ '[^a-z]' and not exists (select 1 from unnest(names) n where public.place_is_state(n) and k like '% ' || n)))
     and k !~ '\m(village|villge|town|district|dist|distt|taluk|taluka|taluq|mandal|nagar|colony|layout|street|road|rd|cross|circle|junction)\M' then return null; end if;
  if odd > 1 and not pin and not (places > 0 and t ~ ',') then return null; end if;
  if odd > 3 then return null; end if;

  -- the City: the first part (between commas) that names a town, without the state and the PIN code
  foreach part in array regexp_split_to_array(t, '\s*(,|/|;|\||\s-|-\s|\.|\s+and\s+|\s+or\s+)\s*') loop
    c := btrim(regexp_replace(part, '(^|\D)[1-8]\d{2} ?\d{3}(\D|$)', '\1 \2', 'g'), ' ,.;:!-_()');
    c := regexp_replace(c, '^((i am|i''m|im|iam|am)\s+)?(from|in|at|near)\s+', '', 'i');
    c := regexp_replace(c, '^((native|city|town|place|village|vill|at post|at|post|po|taluka?|taluq|tal|tq|tk|mandal|dist|distt|district|dt|state|pin ?code|pin)\M\.?\s*[:=-]*\s*)+(?=\S)', '', 'i');   -- "Dist Salem", "State: Tamilnadu", "At post Karad"
    cut := false;
    loop      -- "Udupi Karnataka", "Hyderabad Telangana state", "Goa Margao": the state goes to its own column
      prev := c;
      c := regexp_replace(c, '\s+(state|india)$|^state\s+', '', 'i');
      if c ~ '\s' then
        if public.place_is_state(regexp_replace(c, '^.*?(\S+\s+\S+)$', '\1')) and c ~ '\S+\s+\S+\s+\S+$' then c := regexp_replace(c, '\s+\S+\s+\S+$', '');
        elsif public.place_is_state(regexp_replace(c, '^.*\s', '')) then c := regexp_replace(c, '\s+\S+$', '');
        elsif public.place_is_state(substring(c from '^\S+\s+\S+')) and c ~ '^\S+\s+\S+\s+\S' then c := regexp_replace(c, '^\S+\s+\S+\s+', '');
        elsif public.place_is_state(regexp_replace(c, '\s.*$', '')) and not public.place_is_state(c) then c := regexp_replace(c, '^\S+\s+', ''); end if;
      end if;
      exit when c = prev;
      cut := true;
    end loop;
    cut := cut or c ~* '[\s(](district|dist|distt|dt|taluk|taluka|taluq|mandal)\.?\)?$';   -- "Krishna district", "Krishna (dt)"
    c := coalesce(nullif(btrim(regexp_replace(c, '\s*\([^)]*\)?\s*$', '')), ''), c);
    c := regexp_replace(c, '\s+(town|village|villge|district|dist|distt|dt|taluk|taluka|taluq|tq|tk|po|mandal|mandalam|jilla|zilla|area|side)\.?$', '', 'i');
    -- "Hunsur taluk Mysore" → Hunsur, "Kadapa district Proddatur" → Proddatur, "100 feet road Vijayawada" → Vijayawada
    c := regexp_replace(regexp_replace(c, '\s+(taluka?|taluq|tq|tk|mandal|mandalam)\M.*$', '', 'i'), '^\S+ (district|distt?|dt|jilla|zilla) (?=\S)|^.*\m(street|road|rd|cross) (?=\S{4})', '', 'i');
    if c ~* '\s+city$' and exists (select 1 from public.city_states cs where cs.name = lower(regexp_replace(c, '\s+city$', '', 'i'))) then c := regexp_replace(c, '\s+city$', '', 'i'); end if;
    if cut or public.place_is_state(c) then named := true; end if;
    continue when town <> lower(c) and lower(c) = any(own);
    continue when c !~ '[^\s\d]{2}' or public.place_is_state(c);
    s := btrim(regexp_replace(lower(c), '[][\s,.;:!()/&|_*#+=<>~`"“”‘’–—-]+', ' ', 'g'));
    -- "New", "Dist", "North Street", "Naan", the person's own name: nothing here says which town
    continue when not exists (select 1 from unnest(names) n where (' ' || s || ' ') like '% ' || n || ' %') and not exists (select 1 from regexp_split_to_table(s, '\s+') x where length(x) > 1 and x !~ '^\d+$' and x !~ filler and x !~ local);
    continue when s is distinct from town and regexp_split_to_array(s, '\s+') <@ own and (town is not null or cut);
    continue when s ~ '\m(street|st|road|rd|cross|salai)$' and t ~ ',' and not exists (select 1 from unnest(names) n where n like '% %' and (' ' || s || ' ') like '% ' || n || ' %');   -- "Trichy Road, Coimbatore"
    if town <> all(own) and regexp_split_to_array(s, '\s+') && own and (' ' || s || ' ') like ('% ' || town || ' %') then found := town; exit; end if;   -- "Kalyan Hyderabad" from Kalyan
    -- as typed when every word belongs to an address, else only the town we know
    if not exists (select 1 from regexp_split_to_table(s, '\s+') x where x <> '' and x !~ '^\d+$' and not exists (select 1 from unnest(names) n where n like '% %' and (' ' || n || ' ') like '% ' || x || ' %')
                     and (x ~ filler or not (x ~ local or x = any(coalesce(names, '{}')) or (length(x) >= 5 and x ~ ending and x !~ lookalike))))
       or (s !~ '\s' and (s = any(coalesce(names, '{}')) or (s !~ lookalike and (public.place_alike(s) or (cut and length(s) >= 4))))) 
       or (pin and town is null and s ~ '^[^\s\d]{4,}( [^\s\d]{3,}){0,2}$' and s !~ '\m(street|road|cross|salai|flat|door|plot|house|floor|apartment|apartments|residency|pincode|code)\M') then found := c; exit; end if;
    if town is not null and (' ' || s || ' ') like ('% ' || town || ' %') then found := town; exit; end if;
    -- "Karkala, Karnataka": a town we don't know next to the state they name; the last one before the state, else the first after it
    if (not named or other is null) and s ~ '^[^\s\d]{4,}( [^\s\d]{3,}){0,2}$' and s !~ '\m(street|road|cross|salai)$'
       and not exists (select 1 from regexp_split_to_table(s, '\s+') x where x ~ filler or x = any(own)) then other := c; end if;
  end loop;
  if length(found) > 60 then found := null; end if;
  c := coalesce(found, town, case when named then other end, case when st in ('Delhi', 'Puducherry', 'Chandigarh') then st end);   -- city and state in one
  c := btrim(regexp_replace(c, '[\s–—-]+\d{0,3}$', ''), ' ,.;:!…"“”[]<>+');   -- "Chennai – TN", "Chennai 40"
  -- the state they name wins ("Telangana, Narsapur"); of two places ("Dubai, native Salem", "Hosur, Bangalore") that of the one we file
  s := lower(c); w := null;
  select cs.state into w from public.city_states cs where cs.name = s;
  if nst is not null and w is distinct from 'Outside India' then st := nst;
  elsif w is not null and (not pin or t ~* '\m(native|now|but|working|living|staying|residing|settled|presently|currently)\M') then st := w; end if;
  if nst = 'Andhra Pradesh' and w = 'Telangana' and lower(c) ~ '^(hyd|hyderabad|secunderabad|warangal|hanamkonda|karimnagar|nizamabad|khammam|nalgonda|mahbubnagar|mahabubnagar|adilabad|medak)$' then st := w; end if;   -- "Hyderabad, AP" of the time before 2014
  prev := c;
  if length(c) > 3 or c = lower(c) then c := initcap(c); end if;
  if prev <> upper(prev) then   -- "KK Nagar", "OMR Chennai" keep their capitals
    for w in select x[1] from regexp_matches(prev, '\m([A-Z]{2,3})\M', 'g') x loop c := regexp_replace(c, '\m' || initcap(w) || '\M', w, 'g'); end loop; end if;
  return jsonb_build_object('city', c, 'state', st);
end $$;
revoke all on function public.place_is_state(text) from public, anon, authenticated;
revoke all on function public.place_read(text, text) from public, anon, authenticated;
grant execute on function public.place_is_state(text) to service_role;
grant execute on function public.place_read(text, text) to service_role;

-- The WhatsApp bot's "Where do you live?" (whatsapp function: ask_place, or ask_screen step "place"): whatsapp-webhook hands
-- the reply here. A reply that names a place fills the lead's empty City and/or State and returns them; anything else ("ok",
-- "what is the fee?", a tap on one of our buttons, a long message) returns null and is handled like any other message.
create or replace function public.lead_place_answer(p_lead uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leads; r jsonb; was text;
begin
  select * into l from public.leads where id = p_lead;
  if not found then return null; end if;
  r := public.place_read(p_text, l.name);
  if r is null or coalesce(r->>'city', r->>'state') is null then return null; end if;
  was := concat_ws('|', btrim(l.city), btrim(l.state));
  update public.leads set
      city = case when coalesce(btrim(city), '') = '' and r->>'city' is not null then left(r->>'city', 60) else city end,
      state = case when coalesce(btrim(state), '') = '' and r->>'state' is not null then r->>'state' else state end
    where id = p_lead
    returning * into l;
  if concat_ws('|', btrim(l.city), btrim(l.state)) is distinct from was then   -- no note when both were known already
    insert into public.activities(lead_id, kind, text)
      values (p_lead, 'note', format('WhatsApp answer “%s”: lives in %s', left(p_text, 40),
              coalesce(nullif(concat_ws(', ', nullif(l.city, ''), l.state), ''), 'not clear')));
  end if;
  return jsonb_build_object('city', l.city, 'state', l.state);
end $$;
revoke all on function public.lead_place_answer(uuid, text) from public, anon, authenticated;
grant execute on function public.lead_place_answer(uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- More places (29 Dec 2026): suburbs of Mumbai, towns around Mysuru, new districts, big cities elsewhere, and names in their own script.
-- Left out on purpose: names that people also carry (Srinivasa…, Jhansi, Karna(l), Nadia(d)) and banks (Baroda).
-- ---------------------------------------------------------------------------------------------------------------
insert into public.city_states(name, state)
select btrim(n), v.state from (values
    ('Maharashtra', 'achalpur,ahilyanagar,airoli,alibag,alibaug,amalner,ambajogai,ambernath,badlapur,ballarpur,bandra,baramati,belapur,bhandara,bhandup,bhayandar,bhayander,bhusawal,boisar,borivali,borivli'),
    ('Maharashtra', 'buldana,buldhana,byculla,cbd belapur,chalisgaon,chembur,chhatrapati sambhajinagar,chiplun,dadar,dahanu,dahisar,dharashiv,dharavi,gadchiroli,gadhinglaj,ghansoli,ghatkopar,gondia,goregaon'),
    ('Maharashtra', 'hadapsar,hinganghat,hingoli,hinjawadi,hinjewadi,ichalkaranji,jaysingpur,jogeshwari,kalamboli,kamothe,kandivali,kandivli,karad,khamgaon,kharghar,khopoli,kopar khairane,kopargaon,koparkhairane'),
    ('Maharashtra', 'kothrud,kurla,lonavala,malegaon,manmad,mira bhayandar,mira road,miraj,nala sopara,nalasopara,nallasopara,nandurbar,nasik,palghar,pandharpur,pcmc,phaltan,poona,powai,rahuri,raigad'),
    ('Maharashtra', 'sambhaji nagar,sambhajinagar,sangamner,sanpada,santa cruz,santacruz,sawantwadi,seawoods,shirdi,shrirampur,sindhudurg,talegaon,taloja,titwala,turbhe,udgir,vasai virar,vikhroli,vile parle'),
    ('Maharashtra', 'wakad,washim,अकोला,अमरावती,अहमदनगर,उल्हासनगर,औरंगाबाद,कल्याण,कोल्हापुर,कोल्हापूर,चंद्रपूर,छत्रपती संभाजीनगर,जळगाव,जालना,ठाणे,डोंबिवली,धुळे,नवी मुंबई,नांदेड,नागपुर,नागपूर,नाशिक,नासिक,पनवेल'),
    ('Maharashtra', 'परभणी,पालघर,पुणे,भिवंडी,मुंबई,मुम्बई,यवतमाळ,रत्नागिरी,रायगड,लातूर,वर्धा,सांगली,सातारा,सोलापुर,सोलापूर'),
    ('Karnataka', 'ankola,banashankari,bannerghatta,bannur,bantwal,basavanagudi,beltangady,belthangady,bglr,bhatkal,blore,bommanahalli,btm layout,chamarajnagar,chamrajnagar,chikodi,coorg,dakshina kannada'),
    ('Karnataka', 'dandeli,dharwar,electronic city,gonikoppal,h d kote,hd kote,hdkote,honnavar,hosanagara,hsr layout,indiranagar,j p nagar,jayanagar,jp nagar,k r nagar,k r pet,k r puram,karkala,kengeri,kodagu'),
    ('Karnataka', 'kolar gold fields,kollegal,kollegala,koramangala,kr puram,krishnarajpet,kundapur,kundapura,kushalnagar,kushalnagara,malleshwaram,malleswaram,manipal,marathahalli,moodbidri,mudbidri'),
    ('Karnataka', 'nanjanagudu,nanjangudu,nipani,r t nagar,rajajinagar,ranibennur,rt nagar,sarjapur,shrirangapattana,somwarpet,srirangapattana,t narsipur,t narsipura,thirthahalli,uttara kannada,vijayanagara'),
    ('Karnataka', 'virajpet,whitefield,yelahanka,yelandur,बेंगलुरु,बैंगलोर,பெங்களூரு,பெங்களூர்,ಉಡುಪಿ,ಕಲಬುರಗಿ,ಕಾರವಾರ,ಕೊಡಗು,ಕೊಪ್ಪಳ,ಕೋಲಾರ,ಚಾಮರಾಜನಗರ,ಚಿಕ್ಕಬಳ್ಳಾಪುರ,ಚಿಕ್ಕಮಗಳೂರು,ಚಿತ್ರದುರ್ಗ,ತುಮಕೂರು,ದಾವಣಗೆರೆ,ಧಾರವಾಡ'),
    ('Karnataka', 'ನಂಜನಗೂಡು,ಬಳ್ಳಾರಿ,ಬಾಗಲಕೋಟೆ,ಬೀದರ್,ಬೆಳಗಾವಿ,ಮಂಗಳೂರು,ಮಡಿಕೇರಿ,ಯಾದಗಿರಿ,ರಾಮನಗರ,ರಾಯಚೂರು,ವಿಜಯಪುರ,ಶಿವಮೊಗ್ಗ,ಹಾವೇರಿ,ಹುಣಸೂರು,ಹುಬ್ಬಳ್ಳಿ'),
    ('Tamil Nadu', 'alanganallur,aminjikarai,choolaimedu,colachel,courtallam,courtrallam,gandarvakottai,jayamkondam,jeyankondam,karambakudi,kilpauk,kovilambakkam,kulasekaram,kutralam,mugappair,pandalur'),
    ('Tamil Nadu', 'ponnamaravathi,poompuhar,purasaiwakkam,sengottai,shenkottai,sholavandan,siruseri,tharangambadi,thiruchi,thiruchy,thirumangalam,thisayanvilai,thoothukkudi,thoraipakkam,tiruchi,tisaiyanvilai'),
    ('Tamil Nadu', 'vadipatti,vaitheeswarankoil,veppanthattai,चेन्नई,அரியலூர்,ஆம்பூர்,ஆவடி,இராமநாதபுரம்,ஊட்டி,ஓசூர்,கடலூர்,கன்னியாகுமரி,கரூர்,கள்ளக்குறிச்சி,காஞ்சிபுரம்,காரைக்குடி,கிருஷ்ணகிரி,கும்பகோணம்'),
    ('Tamil Nadu', 'சிவகங்கை,சிவகாசி,செங்கல்பட்டு,தஞ்சை,தருமபுரி,தர்மபுரி,தாம்பரம்,திண்டுக்கல்,திருச்சிராப்பள்ளி,திருப்பத்தூர்,திருப்பூர்,திருவண்ணாமலை,திருவள்ளூர்,திருவாரூர்,தூத்துக்குடி,தென்காசி,தேனி'),
    ('Tamil Nadu', 'நாகப்பட்டினம்,நாகர்கோவில்,நாமக்கல்,நீலகிரி,நெல்லை,பழனி,புதுக்கோட்டை,பெரம்பலூர்,பொள்ளாச்சி,மயிலாடுதுறை,ராணிப்பேட்டை,ராமநாதபுரம்,வாணியம்பாடி,விருதுநகர்,விழுப்புரம்'),
    ('Andhra Pradesh', 'alluri sitarama raju,alluri sitharama raju,anaparthi,anaparthy,araku,araku valley,bheemili,bhimili,dowleswaram,dr br ambedkar konaseema,elamanchili,gopalapatnam,gudlavalleru,hindupuram'),
    ('Andhra Pradesh', 'kaikalur,kaikaluru,kanuru,konaseema,kothavalasa,kovvuru,krishna district,madhurawada,mudigubba,mummidivaram,nidadavolu,ntr district,palacole,palakol,palamaneru,parvathipuram manyam'),
    ('Andhra Pradesh', 'penamaluru,pendurthi,polavaram,poranki,punganuru,railway koduru,rayachoty,renigunta,spsr nellore,sri sathya sai,srisailam,srungavarapukota,sullurupeta,tadepalle,undavalli,yelamanchili'),
    ('Andhra Pradesh', 'yeleswaram,ysr dist,ysr district,అనంతపురం,అనకాపల్లి,అమలాపురం,ఏలూరు,ఒంగోలు,కర్నూలు,గుడివాడ,చిత్తూరు,చీరాల,తాడేపల్లిగూడెం,తెనాలి,నంద్యాల,నరసరావుపేట,ప్రొద్దుటూరు,బాపట్ల,భీమవరం,మంగళగిరి'),
    ('Andhra Pradesh', 'మచిలీపట్నం,మదనపల్లె,రాజమహేంద్రవరం,విజయనగరం,విశాఖ,వైజాగ్,శ్రీకాకుళం,హిందూపురం'),
    ('Telangana', 'bhadradri kothagudem,dornakal,dubbak,jagitial,jayashankar bhupalpally,jogulamba gadwal,komaram bheem,komaram bheem asifabad,kphb,kukatpalle,kumuram bheem asifabad,l b nagar,mancheriyal'),
    ('Telangana', 'maripeda,medchal malkajgiri,nacharam,nagar kurnool,pochampally,rajanna sircilla,sanath nagar,toopran,yadadri,yadadri bhuvanagiri,zahirabad,हैदराबाद,ఆదిలాబాద్,కరీంనగర్,కామారెడ్డి,కొత్తగూడెం'),
    ('Telangana', 'ఖమ్మం,జగిత్యాల,నల్గొండ,నిజామాబాద్,మంచిర్యాల,మహబూబ్ నగర్,మహబూబ్‌నగర్,మెదక్,సంగారెడ్డి,సికింద్రాబాద్,సిద్దిపేట,సూర్యాపేట,హనుమకొండ'),
    ('Kerala', 'adimali,cannanore,chavakkad,cherthala,erattupetta,kanjirappally,kasargod,kasargode,koduvally,kothamangalam,kottakkal,kuttippuram,mavelikara,nedumangad,nedumbassery,nilambur,north paravur'),
    ('Kerala', 'pattambi,quilon,sultan bathery,taliparamba,thaliparamba,thamarassery,valanchery,ആലപ്പുഴ,ഇടുക്കി,എറണാകുളം,കണ്ണൂർ,കാസർകോട്,കാസർഗോഡ്,കൊച്ചി,കൊല്ലം,കോട്ടയം,കോഴിക്കോട്,തിരുവനന്തപുരം,തൃശൂർ,തൃശ്ശൂർ'),
    ('Kerala', 'പത്തനംതിട്ട,പാലക്കാട്,മലപ്പുറം,വയനാട്'),
    ('Goa', 'bicholim,canacona,curchorem,madgaon,mapusa,margao,north goa,panjim,south goa,vasco da gama'),
    ('Puducherry', 'காரைக்கால்,பாண்டிச்சேரி'),
    ('Arunachal Pradesh', 'itanagar'),
    ('Assam', 'dibrugarh,guwahati,silchar'),
    ('Bihar', 'bhagalpur,darbhanga,muzaffarpur,पटना'),
    ('Chandigarh', 'chandigarh'),
    ('Chhattisgarh', 'bhilai,bilaspur,raipur'),
    ('Delhi', 'दिल्ली,नई दिल्ली'),
    ('Gujarat', 'ankleshwar,bharuch,gandhidham,junagadh,mehsana,navsari,palanpur,porbandar,valsad,vapi'),
    ('Haryana', 'ambala,faridabad,panchkula,panipat,rohtak,sonipat'),
    ('Himachal Pradesh', 'shimla'),
    ('Jammu and Kashmir', 'srinagar'),
    ('Jharkhand', 'bokaro,dhanbad,jamshedpur,ranchi'),
    ('Madhya Pradesh', 'burhanpur,chhindwara,khandwa,ratlam,इंदौर,भोपाल'),
    ('Manipur', 'imphal'),
    ('Meghalaya', 'shillong'),
    ('Mizoram', 'aizawl'),
    ('Nagaland', 'dimapur,kohima'),
    ('Odisha', 'balasore,berhampur,rourkela,sambalpur'),
    ('Punjab', 'amritsar,bathinda,jalandhar,ludhiana,mohali,patiala'),
    ('Rajasthan', 'ajmer,alwar,bhilwara,bikaner,jodhpur,udaipur'),
    ('Sikkim', 'gangtok'),
    ('Tripura', 'agartala'),
    ('Uttar Pradesh', 'aligarh,azamgarh,banaras,bareilly,firozabad,gorakhpur,greater noida,mathura,moradabad,saharanpur,कानपुर,लखनऊ,वाराणसी'),
    ('Uttarakhand', 'dehradun,haldwani,haridwar,rishikesh,roorkee'),
    ('West Bengal', 'asansol,durgapur,howrah,siliguri'),
    ('Outside India', 'abudhabi,al ain,al khobar,dammam,fujairah,jubail,kathmandu,khobar,makkah,nepal,ras al khaimah,salalah,sharja')) v(state, names), regexp_split_to_table(v.names, ',') n
on conflict (name) do nothing;
