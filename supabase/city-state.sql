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

-- The WhatsApp bot's "Which town or city do you live in, and which state?" (whatsapp function, ask_screen step
-- "place"): whatsapp-webhook hands the reply here. A reply that names a place fills the lead's empty City and/or
-- State and returns them; anything else ("ok", "what is the fee?", a long message) returns null and is left for
-- the team. "Madurai", "Madurai, Tamil Nadu", "I am from Guntur", "Tamil Nadu" (state only), "Kodumudi" (a town
-- not in the list: City only) all count.
create or replace function public.lead_place_answer(p_lead uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text; st text; c text; parts text[]; l public.leads; first_is_state boolean;
begin
  t := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  t := btrim(regexp_replace(t, '[.!🙏🙂😊👍]+$', ''));
  if t = '' or length(t) > 70 or t ~ '[?？]' or t ~ '^\d{1,2}$' or t ~* '(https?://|www\.)' then return null; end if;
  -- "I am from Madurai", "my native is Salem", "staying in Hosur"
  t := regexp_replace(t, '^((hi|hello|hai|dear|sir|madam|mam|ma''am|good (morning|afternoon|evening)|vanakkam|namaste|namaskaram)[ ,!.]+)+', '', 'i');
  t := regexp_replace(t, '^((i am|i''m|im|iam|we are)\s+)?((from|staying (in|at)|living (in|at)|located (in|at)|in)\s+)', '', 'i');
  t := regexp_replace(t, '^(my\s+)?(city|town|place|native( place)?|district|village|location)(\s+is|\s*:)?\s*', '', 'i');
  t := btrim(regexp_replace(t, '([ ,.]+(sir|madam|mam|ma''am|ji|anna|akka|bro))+$', '', 'i'), ' ,.-');
  if t = '' then return null; end if;
  st := public.state_guess(t);
  -- a sentence that mentions a place ("what is the fee for Chennai") is not an answer; a short one keeps only the state
  if st is not null and lower(t) ~ '(^|\s)(please|pls|call|me|want|need|send|details?|course|fees?|class|training|join|interested|when|what|how|batch|dates?|time|price|cost|online|job|salary|tell|know|can|now)(\s|$)' then
    if array_length(regexp_split_to_array(t, '\s+'), 1) > 4 then return null; end if;
    parts := array[''];
  end if;
  select * into l from public.leads where id = p_lead;
  if not found then return null; end if;
  if st is null then
    -- a town we don't know: only a short answer made of letters, not a word like "ok" or "details", and not their name
    if t !~ '^[[:alpha:][:space:].''-]{3,30}$' or array_length(regexp_split_to_array(t, '\s+'), 1) > 3
       or lower(t) ~ '(^|\s)(please|pls|plz|call|me|my|want|need|send|details?|course|fees?|class|training|join|interested|when|what|how|where|batch|dates?|time|ok|okay|yes|no|not|thanks?|you|i|am|is|the|to|for|about|more|info|kindly|tell|know|can|will|now|today|tomorrow|later|price|cost|online|offline|job|salary|sure|done)(\s|$)'
       or lower(t) ~ '^(ok|okay|okk|yes|yeah|ya|no|hi|hello|hai|thanks|thank you|thank u|tq|sure|fine|good|hmm+|details|detail|info|information|fee|fees|price|call me|interested|not interested|send|send details|later|wait|sir|madam|mam|done|noted|welcome)$'
       or exists (select 1 from regexp_split_to_table(lower(coalesce(l.name, '')), '[^[:alpha:]]+') w where length(w) >= 3 and lower(t) ~ ('(^|\s)' || w || '(\s|$)'))
    then return null; end if;
  end if;
  if parts is null then parts := regexp_split_to_array(t, '\s*(,|\n|/|;| - |\s+and\s+)\s*'); end if;
  c := nullif(btrim(parts[1]), '');
  -- "Tamil Nadu" or "Tamil Nadu, Madurai": the first part is the state, so the city is the next part (if any)
  first_is_state := exists (select 1 from public.city_states cs where cs.name = lower(c)
                     and (replace(cs.name, ' ', '') = replace(lower(cs.state), ' ', '') or length(cs.name) <= 3
                          or cs.name in ('andhra','andra','tamil','tamilnad','tamizhnadu','telengana','telungana','telugana','telanagana','telagana','karnatak','maharastra','orissa','andhrapradesh','andrapradesh','andra pradesh','tamil nadu india','தமிழ்நாடு','தமிழ் நாடு','ఆంధ్రప్రదేశ్','ఆంధ్ర ప్రదేశ్','తెలంగాణ','ಕರ್ನಾಟಕ','കേരളം')));
  if first_is_state then c := nullif(btrim(coalesce(parts[2], '')), ''); end if;
  if c is not null and (length(c) > 40 or c ~ '\d{3}') then c := btrim(regexp_replace(c, '\s*\d{3} ?\d{3}\s*', ' ', 'g')); end if;
  update public.leads set
      city = case when coalesce(btrim(city), '') = '' and c is not null then left(c, 60) else city end,
      state = case when coalesce(btrim(state), '') = '' and st is not null then st else state end
    where id = p_lead
    returning * into l;
  insert into public.activities(lead_id, kind, text)
    values (p_lead, 'note', format('WhatsApp answer “%s”: lives in %s', left(p_text, 40),
            coalesce(nullif(concat_ws(', ', nullif(l.city, ''), l.state), ''), 'not clear')));
  return jsonb_build_object('city', l.city, 'state', l.state);
end $$;
revoke all on function public.lead_place_answer(uuid, text) from public, anon, authenticated;
grant execute on function public.lead_place_answer(uuid, text) to service_role;
