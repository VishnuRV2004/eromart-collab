import {catalog} from './locale-catalog.mjs';
import {sampleRetailLocale} from './sample-retail-locale.mjs';

export const locales=new Map([['en','English'],['ta','தமிழ்'],['te','తెలుగు'],['ml','മലയാളം'],['hi','हिन्दी'],['kn','ಕನ್ನಡ'],['bn','বাংলা'],['gu','ગુજરાતી']]);

const labels=[
  ['Home','முகப்பு','హోమ్','ഹോം','होम'],
  ['Billing','பில்லிங்','బిల్లింగ్','ബില്ലിംഗ്','बिलिंग'],
  ['Tables','மேசைகள்','టేబుళ్లు','മേശകൾ','टेबल'],
  ['Kitchen','சமையலறை','వంటగది','അടുക്കള','रसोई'],
  ['Cake orders','கேக் ஆர்டர்கள்','కేక్ ఆర్డర్లు','കേക്ക് ഓർഡറുകൾ','केक ऑर्डर'],
  ['Receipts','ரசீதுகள்','రసీదులు','രസീതുകൾ','रसीदें'],
  ['Reports','அறிக்கைகள்','నివేదికలు','റിപ്പോർട്ടുകൾ','रिपोर्ट'],
  ['Customers','வாடிக்கையாளர்கள்','కస్టమర్లు','ഉപഭോക്താക്കൾ','ग्राहक'],
  ['Customer','வாடிக்கையாளர்','కస్టమర్','ഉപഭോക്താവ്','ग्राहक'],
  ['Walk-in customer','நேரடி வாடிக்கையாளர்','వాక్-ఇన్ కస్టమర్','നേരിട്ട് വന്ന ഉപഭോക്താവ്','वॉक-इन ग्राहक'],
  ['Add customer','வாடிக்கையாளரைச் சேர்','కస్టమర్‌ను జోడించండి','ഉപഭോക്താവിനെ ചേർക്കുക','ग्राहक जोड़ें'],
  ['Change customer','வாடிக்கையாளரை மாற்று','కస్టమర్‌ను మార్చండి','ഉപഭോക്താവിനെ മാറ്റുക','ग्राहक बदलें'],
  ['Add new customer','புதிய வாடிக்கையாளரைச் சேர்','కొత్త కస్టమర్‌ను జోడించండి','പുതിയ ഉപഭോക്താവിനെ ചേർക്കുക','नया ग्राहक जोड़ें'],
  ['Use customer','வாடிக்கையாளரைத் தேர்ந்தெடு','కస్టమర్‌ను ఎంచుకోండి','ഉപഭോക്താവിനെ തിരഞ്ഞെടുക്കുക','ग्राहक चुनें'],
  ['Save customer','வாடிக்கையாளரைச் சேமி','కస్టమర్‌ను సేవ్ చేయండి','ഉപഭോക്താവിനെ സൂക്ഷിക്കുക','ग्राहक सहेजें'],
  ['Customer selected.','வாடிக்கையாளர் தேர்ந்தெடுக்கப்பட்டார்.','కస్టమర్ ఎంపికయ్యారు.','ഉപഭോക്താവിനെ തിരഞ്ഞെടുത്തു.','ग्राहक चुन लिया गया।'],
  ['Change table','மேசையை மாற்று','టేబుల్ మార్చండి','മേശ മാറ്റുക','टेबल बदलें'],
  ['Table','மேசை','టేబుల్','മേശ','टेबल'],
  ['In use','பயன்பாட்டில் உள்ளது','వాడుకలో ఉంది','ഉപയോഗത്തിലാണ്','उपयोग में है'],
  ['Open kitchen tickets will follow the new table.','நிலுவைச் சமையல் சீட்டுகள் புதிய மேசைக்கு மாற்றப்படும்.','తెరిచిన వంట చీటీలు కొత్త టేబుల్‌కు మారతాయి.','തുറന്ന അടുക്കള ടിക്കറ്റുകൾ പുതിയ മേശയിലേക്ക് മാറും.','खुली रसोई पर्चियाँ नई टेबल पर जाएँगी।'],
  ['Table changed.','மேசை மாற்றப்பட்டது.','టేబుల్ మార్చబడింది.','മേശ മാറ്റി.','टेबल बदल दी गई।'],
  ['Stock','இருப்பு','నిల్వ','സ്റ്റോക്ക്','स्टॉक'],
  ['Menu','உணவுப் பட்டியல்','మెనూ','മെനു','मेनू'],
  ['Settings','அமைப்புகள்','సెట్టింగ్‌లు','ക്രമീകരണങ്ങൾ','सेटिंग्स'],
  ['Workspace','பணியிடம்','కార్యస్థలం','പ്രവർത്തന സ്ഥലം','कार्यस्थल'],
  ['Sales','விற்பனை','అమ్మకాలు','വിൽപ്പന','बिक्री'],
  ['Stock & setup','இருப்பு மற்றும் அமைப்புகள்','నిల్వ మరియు సెటప్','സ്റ്റോക്കും സജ്ജീകരണവും','स्टॉक और सेटअप'],
  ['Customize','தனிப்பயனாக்கு','అనుకూలీకరించండి','ഇഷ്ടാനുസൃതമാക്കുക','अनुकूलित करें'],
  ['Customize sidebar','பக்கப்பட்டியைத் தனிப்பயனாக்கு','పక్క పట్టీని అనుకూలీకరించండి','സൈഡ്‌ബാർ ഇഷ്ടാനുസൃതമാക്കുക','साइडबार अनुकूलित करें'],
  ['Expand sidebar','பக்கப்பட்டியை விரி','పక్క పట్టీని విస్తరించండి','സൈഡ്‌ബാർ വികസിപ്പിക്കുക','साइडबार फैलाएँ'],
  ['Retract sidebar','பக்கப்பட்டியைச் சுருக்கு','పక్క పట్టీని కుదించండి','സൈഡ്‌ബാർ ചുരുക്കുക','साइडबार समेटें'],
  ['Choose which modules to show and reorder them within each section.','ஒவ்வொரு பிரிவிலும் காட்ட வேண்டிய தொகுதிகளையும் அவற்றின் வரிசையையும் தேர்ந்தெடுக்கவும்.','ప్రతి విభాగంలో చూపే మాడ్యూళ్లను ఎంచుకుని వాటి క్రమాన్ని మార్చండి.','ഓരോ വിഭാഗത്തിലും കാണിക്കേണ്ട മൊഡ്യൂളുകളും അവയുടെ ക്രമവും തിരഞ്ഞെടുക്കുക.','हर अनुभाग में दिखने वाले मॉड्यूल और उनका क्रम चुनें।'],
  ['Move up','மேலே நகர்த்து','పైకి తరలించండి','മുകളിലേക്ക് നീക്കുക','ऊपर ले जाएँ'],
  ['Move down','கீழே நகர்த்து','కిందికి తరలించండి','താഴേക്ക് നീക്കുക','नीचे ले जाएँ'],
  ['Reset sidebar','பக்கப்பட்டியை மீட்டமை','పక్క పట్టీని రీసెట్ చేయండి','സൈഡ്‌ബാർ പുനഃസ്ഥാപിക്കുക','साइडबार रीसेट करें'],
  ['Save sidebar','பக்கப்பட்டியைச் சேமி','పక్క పట్టీని సేవ్ చేయండి','സൈഡ്‌ബാർ സൂക്ഷിക്കുക','साइडबार सहेजें'],
  ['Keep at least one module visible.','குறைந்தது ஒரு தொகுதியையாவது காட்டவும்.','కనీసం ఒక మాడ్యూల్ కనిపించేలా ఉంచండి.','കുറഞ്ഞത് ഒരു മൊഡ്യൂളെങ്കിലും കാണിക്കണം.','कम से कम एक मॉड्यूल दिखाएँ।'],
  ['Sidebar saved.','பக்கப்பட்டி சேமிக்கப்பட்டது.','పక్క పట్టీ సేవ్ అయింది.','സൈഡ്‌ബാർ സൂക്ഷിച്ചു.','साइडबार सहेजा गया।'],
  ['Dashboard','டாஷ்போர்டு','డాష్‌బోర్డ్','ഡാഷ്ബോർഡ്','डैशबोर्ड'],
  ['Today','இன்று','నేడు','ഇന്ന്','आज'],
  ['7 days','7 நாட்கள்','7 రోజులు','7 ദിവസം','7 दिन'],
  ['From','முதல்','నుండి','മുതൽ','से'],
  ['To','வரை','వరకు','വരെ','तक'],
  ['Gross sales','மொத்த விற்பனை','మొత్తం అమ్మకాలు','മൊത്ത വിൽപ്പന','सकल बिक्री'],
  ['Open orders','நிலுவை ஆர்டர்கள்','తెరిచిన ఆర్డర్లు','തുറന്ന ഓർഡറുകൾ','खुले ऑर्डर'],
  ['Kitchen queue','சமையல் வரிசை','వంట క్రమం','അടുക്കള ക്യൂ','रसोई कतार'],
  ['Low stock','குறைந்த இருப்பு','తక్కువ నిల్వ','കുറഞ്ഞ സ്റ്റോക്ക്','कम स्टॉक'],
  ['New bill','புதிய பில்','కొత్త బిల్లు','പുതിയ ബിൽ','नया बिल'],
  ['Quick bill','விரைவு பில்','త్వరిత బిల్లు','ദ്രുത ബിൽ','त्वरित बिल'],
  ['Dine-in','உள்ளே சாப்பிட','అక్కడే భోజనం','ഇവിടെ കഴിക്കാൻ','यहीं खाएँ'],
  ['Pickup','பார்சல்','పార్సెల్','പാഴ്‌സൽ','पार्सल'],
  ['Delivery','டெலிவரி','డెలివరీ','ഡെലിവറി','डिलीवरी'],
  ['Find an item','பொருளைத் தேடுக','వస్తువును వెతకండి','ഇനം തിരയുക','आइटम खोजें'],
  ['Name, code or barcode','பெயர், குறியீடு அல்லது பார்கோடு','పేరు, కోడ్ లేదా బార్‌కోడ్','പേര്, കോഡ് അല്ലെങ്കിൽ ബാർകോഡ്','नाम, कोड या बारकोड'],
  ['All','அனைத்தும்','అన్నీ','എല്ലാം','सभी'],
  ['Breads','ரொட்டி வகைகள்','బ్రెడ్ రకాలు','ബ്രെഡ് ഇനങ്ങൾ','ब्रेड'],
  ['Cakes','கேக் வகைகள்','కేకులు','കേക്കുകൾ','केक'],
  ['Pastries','பேஸ்ட்ரி வகைகள்','పేస్ట్రీలు','പേസ്ട്രികൾ','पेस्ट्री'],
  ['South Indian','தென்னிந்திய உணவு','దక్షిణ భారత వంటలు','ദക്ഷിണേന്ത്യൻ വിഭവങ്ങൾ','दक्षिण भारतीय'],
  ['Mains','முதன்மை உணவுகள்','ప్రధాన వంటకాలు','പ്രധാന വിഭവങ്ങൾ','मुख्य व्यंजन'],
  ['Snacks','சிற்றுண்டிகள்','చిరుతిళ్లు','ലഘുഭക്ഷണം','नाश्ता'],
  ['Drinks','பானங்கள்','పానీయాలు','പാനീയങ്ങൾ','पेय'],
  ['Desserts','இனிப்புகள்','తీపి పదార్థాలు','മധുരപലഹാരങ്ങൾ','मिठाइयाँ'],
  ['Photo grid','படங்களுடன்','చిత్రాలతో','ചിത്രങ്ങളോടെ','फ़ोटो ग्रिड'],
  ['Current order','தற்போதைய ஆர்டர்','ప్రస్తుత ఆర్డర్','നിലവിലെ ഓർഡർ','वर्तमान ऑर्डर'],
  ['Your order is empty','ஆர்டரில் பொருட்கள் இல்லை','ఆర్డర్‌లో వస్తువులు లేవు','ഓർഡറിൽ ഇനങ്ങളില്ല','ऑर्डर में कोई आइटम नहीं है'],
  ['Add an item from the menu to begin.','தொடங்கப் பட்டியலிலிருந்து பொருளைச் சேர்க்கவும்.','మొదలుపెట్టడానికి మెనూ నుంచి వస్తువును జోడించండి.','തുടങ്ങാൻ മെനുവിൽ നിന്ന് ഇനം ചേർക്കുക.','शुरू करने के लिए मेनू से आइटम जोड़ें।'],
  ['No matching items','பொருந்தும் பொருட்கள் இல்லை','సరిపోలే వస్తువులు లేవు','പൊരുത്തപ്പെടുന്ന ഇനങ്ങളില്ല','कोई मेल खाता आइटम नहीं'],
  ['Try another name, code, barcode, or category.','வேறு பெயர், குறியீடு, பார்கோடு அல்லது வகையை முயற்சிக்கவும்.','మరొక పేరు, కోడ్, బార్‌కోడ్ లేదా వర్గాన్ని ప్రయత్నించండి.','മറ്റൊരു പേര്, കോഡ്, ബാർകോഡ് അല്ലെങ്കിൽ വിഭാഗം പരീക്ഷിക്കുക.','कोई दूसरा नाम, कोड, बारकोड या श्रेणी आज़माएँ।'],
  ['Subtotal','கூட்டுத்தொகை','ఉప మొత్తం','ഉപമൊത്തം','उप-योग'],
  ['Tax','வரி','పన్ను','നികുതി','कर'],
  ['Total','மொத்தம்','మొత్తం','ആകെ','कुल'],
  ['Discount','தள்ளுபடி','తగ్గింపు','കിഴിവ്','छूट'],
  ['Clear bill','பில்லை அழி','బిల్లు ఖాళీ చేయండి','ബിൽ മായ്ക്കുക','बिल साफ़ करें'],
  ['Save KOT','சமையல் சீட்டைச் சேமி','వంట చీటీని సేవ్ చేయండి','അടുക്കള ടിക്കറ്റ് സൂക്ഷിക്കുക','रसोई पर्ची सहेजें'],
  ['Save & print KOT','சமையல் சீட்டைச் சேமித்து அச்சிடு','వంట చీటీని సేవ్ చేసి ముద్రించండి','അടുക്കള ടിക്കറ്റ് സൂക്ഷിച്ച് അച്ചടിക്കുക','रसोई पर्ची सहेजें और प्रिंट करें'],
  ['Save & print bill','பில்லைச் சேமித்து அச்சிடு','బిల్లును సేవ్ చేసి ముద్రించండి','ബിൽ സൂക്ഷിച്ച് അച്ചടിക്കുക','बिल सहेजें और प्रिंट करें'],
  ['Photo credits','படங்களின் நன்றி விவரம்','చిత్రాల మూలాలు','ചിത്രങ്ങളുടെ കടപ്പാട്','फ़ोटो श्रेय'],
  ['Take payment','பணம் பெற','చెల్లింపు తీసుకోండి','പണം സ്വീകരിക്കുക','भुगतान लें'],
  ['Resume payment','பணம் பெறுவதைத் தொடர்','చెల్లింపును కొనసాగించండి','പണമിടപാട് തുടരുക','भुगतान जारी रखें'],
  ['Payment method','பணம் செலுத்தும் முறை','చెల్లింపు పద్ధతి','പണമടയ്ക്കുന്ന രീതി','भुगतान का तरीका'],
  ['Cash','ரொக்கம்','నగదు','പണം','नकद'],
  ['Card','அட்டை','కార్డు','കാർഡ്','कार्ड'],
  ['Credit','கடன்','అరువు','കടം','उधार'],
  ['Split','பிரித்துச் செலுத்துதல்','విభజిత చెల్లింపు','വിഭജിച്ച പേയ്‌മെന്റ്','बाँटकर भुगतान'],
  ['Cash received (₹)','பெற்ற ரொக்கம் (₹)','అందుకున్న నగదు (₹)','ലഭിച്ച പണം (₹)','प्राप्त नकद (₹)'],
  ['Record payment','பணப் பதிவைச் சேமி','చెల్లింపును నమోదు చేయండి','പണമിടപാട് രേഖപ്പെടുത്തുക','भुगतान दर्ज करें'],
  ['Cancel','ரத்து செய்','రద్దు చేయండి','റദ്ദാക്കുക','रद्द करें'],
  ['Close dialog','சாளரத்தை மூடு','విండోను మూసివేయండి','ജാലകം അടയ്ക്കുക','विंडो बंद करें'],
  ['Print receipt','ரசீதை அச்சிடு','రసీదును ముద్రించండి','രസീത് അച്ചടിക്കുക','रसीद प्रिंट करें'],
  ['Print copy','நகலை அச்சிடு','ప్రతిని ముద్రించండి','പകർപ്പ് അച്ചടിക്കുക','प्रति प्रिंट करें'],
  ['Kitchen note','சமையல் குறிப்பு','వంట సూచన','അടുക്കള കുറിപ്പ്','रसोई नोट'],
  ['Kitchen tickets','சமையல் சீட்டுகள்','వంట చీటీలు','അടുക്കള ടിക്കറ്റുകൾ','रसोई पर्चियाँ'],
  ['New','புதியது','కొత్తది','പുതിയത്','नया'],
  ['Preparing','தயாராகிறது','తయారవుతోంది','തയ്യാറാക്കുന്നു','बन रहा है'],
  ['Ready','தயார்','సిద్ధం','തയ്യാർ','तैयार'],
  ['Served','பரிமாறப்பட்டது','వడ్డించారు','വിളമ്പി','परोसा गया'],
  ['Available','கிடைக்கும்','అందుబాటులో ఉంది','ലഭ്യമാണ്','उपलब्ध'],
  ['Sold out','விற்றுத் தீர்ந்தது','అమ్ముడైంది','തീർന്നു','बिक गया'],
  ['Register settings','கவுண்டர் அமைப்புகள்','కౌంటర్ సెట్టింగ్‌లు','കൗണ്ടർ ക്രമീകരണങ്ങൾ','काउंटर सेटिंग्स'],
  ['Register language','கவுண்டர் மொழி','కౌంటర్ భాష','കൗണ്ടർ ഭാഷ','काउंटर भाषा'],
  ['Save language','மொழியைச் சேமி','భాషను సేవ్ చేయండి','ഭാഷ സൂക്ഷിക്കുക','भाषा सहेजें'],
  ['Language saved.','மொழி சேமிக்கப்பட்டது.','భాష సేవ్ చేయబడింది.','ഭാഷ സൂക്ഷിച്ചു.','भाषा सहेजी गई।'],
  ['Item photo','பொருளின் படம்','వస్తువు చిత్రం','ഇനത്തിന്റെ ചിത്രം','आइटम की फ़ोटो'],
  ['Choose photo','படத்தைத் தேர்ந்தெடு','చిత్రాన్ని ఎంచుకోండి','ചിത്രം തിരഞ്ഞെടുക്കുക','फ़ोटो चुनें'],
  ['Save photo','படத்தைச் சேமி','చిత్రాన్ని సేవ్ చేయండి','ചിത്രം സൂക്ഷിക്കുക','फ़ोटो सहेजें'],
  ['Remove photo','படத்தை நீக்கு','చిత్రాన్ని తీసివేయండి','ചിത്രം നീക്കുക','फ़ोटो हटाएँ'],
  ['Regional item names','வட்டார மொழிப் பெயர்கள்','ప్రాంతీయ భాషా పేర్లు','പ്രാദേശിക ഭാഷാ പേരുകൾ','क्षेत्रीय नाम'],
  ['Bluetooth printer','புளூடூத் பிரிண்டர்','బ్లూటూత్ ప్రింటర్','ബ്ലൂടൂത്ത് പ്രിന്റർ','ब्लूटूथ प्रिंटर'],
  ['Connect printer','பிரிண்டரை இணை','ప్రింటర్‌ను కనెక్ట్ చేయండి','പ്രിന്റർ ബന്ധിപ്പിക്കുക','प्रिंटर कनेक्ट करें'],
  ['No printer connected','பிரிண்டர் இணைக்கப்படவில்லை','ప్రింటర్ కనెక్ట్ కాలేదు','പ്രിന്റർ ബന്ധിപ്പിച്ചിട്ടില്ല','कोई प्रिंटर कनेक्ट नहीं है'],
  ['Print test receipt','சோதனை ரசீதை அச்சிடு','టెస్ట్ రసీదు ప్రింట్ చేయండి','ടെസ്റ്റ് രസീത് പ്രിന്റ് ചെയ്യുക','टेस्ट रसीद प्रिंट करें'],
  ['Receipt not printed','ரசீது அச்சிடப்படவில்லை','రసీదు ప్రింట్ కాలేదు','രസീത് പ്രിന്റ് ചെയ്തില്ല','रसीद प्रिंट नहीं हुई'],
  ['Printing…','அச்சிடுகிறது…','ప్రింట్ అవుతోంది…','പ്രിന്റ് ചെയ്യുന്നു…','प्रिंट हो रहा है…'],
  ['Bluetooth is off. Turn it on and try again.','புளூடூத் அணைந்துள்ளது. அதை இயக்கி மீண்டும் முயற்சிக்கவும்.','బ్లూటూత్ ఆఫ్‌లో ఉంది. ఆన్ చేసి మళ్లీ ప్రయత్నించండి.','ബ്ലൂടൂത്ത് ഓഫാണ്. ഓണാക്കി വീണ്ടും ശ്രമിക്കുക.','ब्लूटूथ बंद है। इसे चालू करके फिर कोशिश करें।']
];
const messages=new Map(labels.map(([key,...rest])=>[key,new Map([...locales.keys()].slice(1).map((language,index)=>[language,rest[index]]))]));
const reviewed=new Map([
  ["Print UPI QR", ["UPI QR-ஐ அச்சிடு", "UPI QR ప్రింట్ చేయండి", "UPI QR പ്രിന്റ് ചെയ്യുക", "UPI QR प्रिंट करें", "UPI QR ಮುದ್ರಿಸಿ", "UPI QR প্রিন্ট করুন", "UPI QR પ્રિન્ટ કરો"]],
  ["Shop UPI ID", ["கடை UPI ID", "షాప్ UPI ID", "കടയുടെ UPI ID", "दुकान की UPI ID", "ಅಂಗಡಿಯ UPI ID", "দোকানের UPI ID", "દુકાનની UPI ID"]],
  ["UPI QR", ["UPI QR", "UPI QR", "UPI QR", "UPI QR", "UPI QR", "UPI QR", "UPI QR"]],
  ["Set the shop UPI ID in Receipt printing to generate a QR.", ["QR உருவாக்க ரசீது அச்சிடலில் கடையின் UPI ID-ஐ அமைக்கவும்.", "QR కోసం రసీదు ప్రింటింగ్‌లో షాప్ UPI ID నమోదు చేయండి.", "QR സൃഷ്ടിക്കാൻ രസീത് പ്രിന്റിംഗിൽ കടയുടെ UPI ID നൽകുക.", "QR बनाने के लिए रसीद प्रिंटिंग में दुकान की UPI ID दर्ज करें।", "QR ರಚಿಸಲು ರಸೀದಿ ಮುದ್ರಣದಲ್ಲಿ ಅಂಗಡಿಯ UPI ID ನಮೂದಿಸಿ.", "QR তৈরি করতে রসিদ প্রিন্টিংয়ে দোকানের UPI ID দিন।", "QR બનાવવા રસીદ પ્રિન્ટિંગમાં દુકાનની UPI ID દાખલ કરો."]],
  ["Used for the UPI amount QR at checkout and on the bill.", ["பணம் செலுத்தும் திரையிலும் பில்லிலும் UPI தொகைக்கான QR உருவாக்கப் பயன்படும்.", "చెక్‌అవుట్‌లో మరియు బిల్లులో UPI మొత్తానికి QR కోసం ఉపయోగిస్తారు.", "ചെക്ക്ഔട്ടിലും ബില്ലിലും UPI തുകയുടെ QR സൃഷ്ടിക്കാൻ ഉപയോഗിക്കുന്നു.", "चेकआउट और बिल पर UPI राशि का QR बनाने के लिए उपयोग होगा।", "ಚೆಕ್‌ಔಟ್ ಮತ್ತು ಬಿಲ್‌ನಲ್ಲಿ UPI ಮೊತ್ತದ QR ರಚಿಸಲು ಬಳಸಲಾಗುತ್ತದೆ.", "চেকআউট ও বিলে UPI টাকার QR তৈরিতে ব্যবহৃত হবে।", "ચેકઆઉટ અને બિલ પર UPI રકમનો QR બનાવવા વપરાશે."]],
  ["Confirm payment in your UPI app before saving.", ["சேமிக்கும் முன் உங்கள் UPI செயலியில் பணம் வந்ததை உறுதிசெய்யவும்.", "సేవ్ చేసే ముందు మీ UPI యాప్‌లో చెల్లింపు అందిందో నిర్ధారించండి.", "സേവ് ചെയ്യുന്നതിന് മുമ്പ് UPI ആപ്പിൽ പണം ലഭിച്ചെന്ന് ഉറപ്പാക്കുക.", "सहेजने से पहले अपने UPI ऐप में भुगतान मिलने की पुष्टि करें।", "ಉಳಿಸುವ ಮೊದಲು ನಿಮ್ಮ UPI ಆ್ಯಪ್‌ನಲ್ಲಿ ಪಾವತಿ ಬಂದಿರುವುದನ್ನು ಖಚಿತಪಡಿಸಿ.", "সেভ করার আগে আপনার UPI অ্যাপে টাকা পাওয়া নিশ্চিত করুন।", "સાચવતા પહેલાં તમારી UPI એપમાં ચુકવણી મળ્યાની ખાતરી કરો."]],
  ["Enter a valid shop UPI ID, such as shop@bank.", ["shop@bank போன்ற சரியான கடை UPI ID-ஐ உள்ளிடவும்.", "shop@bank వంటి సరైన షాప్ UPI ID నమోదు చేయండి.", "shop@bank പോലുള്ള സാധുവായ കടയുടെ UPI ID നൽകുക.", "shop@bank जैसी मान्य दुकान UPI ID दर्ज करें।", "shop@bank ನಂತಹ ಮಾನ್ಯ ಅಂಗಡಿ UPI ID ನಮೂದಿಸಿ.", "shop@bank-এর মতো সঠিক দোকানের UPI ID দিন।", "shop@bank જેવી માન્ય દુકાનની UPI ID દાખલ કરો."]],

  ['Cash outside shifts',['பணிப்பகுதிக்கு வெளியே உள்ள ரொக்கம்','షిఫ్ట్ వెలుపల నగదు','ഷിഫ്റ്റിന് പുറത്തുള്ള പണം','शिफ्ट के बाहर नकद','ಪಾಳಿಯ ಹೊರಗಿನ ನಗದು','শিফটের বাইরে নগদ','શિફ્ટની બહારની રોકડ']],
  ['Transactions outside shifts',['பணிப்பகுதிக்கு வெளியே உள்ள பரிவர்த்தனைகள்','షిఫ్ట్ వెలుపల లావాదేవీలు','ഷിഫ്റ്റിന് പുറത്തുള്ള ഇടപാടുകൾ','शिफ्ट के बाहर लेनदेन','ಪಾಳಿಯ ಹೊರಗಿನ ವ್ಯವಹಾರಗಳು','শিফটের বাইরে লেনদেন','શિફ્ટની બહારના વ્યવહારો']],
  ['Review separately; not included in this shift.',['தனியாகச் சரிபார்க்கவும்; இந்தப் பணிப்பகுதியில் சேர்க்கப்படவில்லை.','విడిగా సమీక్షించండి; ఈ షిఫ్ట్‌లో చేర్చలేదు.','വേറെ പരിശോധിക്കുക; ഈ ഷിഫ്റ്റിൽ ഉൾപ്പെടുത്തിയിട്ടില്ല.','अलग से जाँचें; इस शिफ्ट में शामिल नहीं है।','ಪ್ರತ್ಯೇಕವಾಗಿ ಪರಿಶೀಲಿಸಿ; ಈ ಪಾಳಿಯಲ್ಲಿ ಸೇರಿಲ್ಲ.','আলাদাভাবে পর্যালোচনা করুন; এই শিফটে অন্তর্ভুক্ত নয়।','અલગથી તપાસો; આ શિફ્ટમાં સામેલ નથી.']],
  ['Included in the reconciliation below.',['கீழே உள்ள பணச் சரிபார்ப்பில் சேர்க்கப்பட்டுள்ளது.','దిగువ నగదు సరిపోలికలో చేర్చబడింది.','താഴെയുള്ള പണപ്പൊരുത്തത്തിൽ ഉൾപ്പെടുത്തിയിട്ടുണ്ട്.','नीचे दिए गए नकद मिलान में शामिल है।','ಕೆಳಗಿನ ನಗದು ಹೊಂದಾಣಿಕೆಯಲ್ಲಿ ಸೇರಿಸಲಾಗಿದೆ.','নিচের নগদ হিসাবে অন্তর্ভুক্ত।','નીચેના રોકડ મેળવણીમાં સામેલ છે.']],
  ['Filters',['வடிகட்டிகள்','ఫిల్టర్లు','ഫിൽട്ടറുകൾ','फ़िल्टर','ಫಿಲ್ಟರ್‌ಗಳು','ফিল্টার','ફિલ્ટર્સ']],
  ['Bill number',['பில் எண்','బిల్లు సంఖ్య','ബിൽ നമ്പർ','बिल नंबर','ಬಿಲ್ ಸಂಖ್ಯೆ','বিল নম্বর','બિલ નંબર']],
  ['Track stock',['இருப்பைக் கண்காணி','స్టాక్‌ను ట్రాక్ చేయండి','സ്റ്റോക്ക് നിരീക്ഷിക്കുക','स्टॉक ट्रैक करें','ದಾಸ್ತಾನು ಗಮನಿಸಿ','স্টক হিসাব রাখুন','સ્ટોક ટ્રૅક કરો']],
  ['Customer for credit',['கடன் வாடிக்கையாளர்','క్రెడిట్ కస్టమర్','കടം വാങ്ങുന്ന ഉപഭോക്താവ്','उधार ग्राहक','ಸಾಲದ ಗ್ರಾಹಕ','বাকি খাতার গ্রাহক','ઉધાર ગ્રાહક']],
  ['Add a new customer',['புதிய வாடிக்கையாளரைச் சேர்','కొత్త కస్టమర్‌ను జోడించండి','പുതിയ ഉപഭോക്താവിനെ ചേർക്കുക','नया ग्राहक जोड़ें','ಹೊಸ ಗ್ರಾಹಕರನ್ನು ಸೇರಿಸಿ','নতুন গ্রাহক যোগ করুন','નવો ગ્રાહક ઉમેરો']],
  ['No limit',['வரம்பு இல்லை','పరిమితి లేదు','പരിധിയില്ല','कोई सीमा नहीं','ಮಿತಿಯಿಲ್ಲ','কোনো সীমা নেই','કોઈ મર્યાદા નથી']],
  ['Outstanding',['நிலுவை','బకాయి','കുടിശ്ശിക','बकाया','ಬಾಕಿ','বকেয়া','બાકી']],
  ['Payment breakdown',['கட்டண விவரம்','చెల్లింపు వివరాలు','പേയ്‌മെന്റ് വിശദാംശങ്ങൾ','भुगतान विवरण','ಪಾವತಿ ವಿವರ','পেমেন্টের বিবরণ','ચુકવણી વિગતો']],
  ['Complete bill',['பில்லை முடிக்கவும்','బిల్లును పూర్తి చేయండి','ബിൽ പൂർത്തിയാക്കുക','बिल पूरा करें','ಬಿಲ್ ಪೂರ್ಣಗೊಳಿಸಿ','বিল সম্পূর্ণ করুন','બિલ પૂર્ણ કરો']],
  ['Stock on hand',['கையிருப்பு','అందుబాటులో ఉన్న నిల్వ','ലഭ്യമായ സ്റ്റോക്ക്','उपलब्ध स्टॉक','ಲಭ್ಯವಿರುವ ದಾಸ್ತಾನು','উপলব্ধ স্টক','ઉપલબ્ધ સ્ટોક']],
  ['Add',['சேர்','జోడించండి','ചേർക്കുക','जोड़ें','ಸೇರಿಸಿ','যোগ করুন','ઉમેરો']],
  ['Decrease',['குறை','తగ్గించండి','കുറയ്ക്കുക','घटाएँ','ಕಡಿಮೆ ಮಾಡಿ','কমান','ઘટાડો']],
  ['Increase',['கூட்டு','పెంచండి','കൂട്ടുക','बढ़ाएँ','ಹೆಚ್ಚಿಸಿ','বাড়ান','વધારો']],
  ['Unit price for',['ஒன்றின் விலை','ఒక్కో వస్తువు ధర','ഒന്നിന്റെ വില','प्रति इकाई मूल्य','ಪ್ರತಿ ಘಟಕದ ಬೆಲೆ','প্রতি এককের দাম','એકમની કિંમત']],
  ['Note for',['குறிப்பு:','గమనిక:','കുറിപ്പ്:','नोट:','ಟಿಪ್ಪಣಿ:','নোট:','નોંધ:']],
  ['Register',['பதிவகம்','రిజిస్టర్','രജിസ്റ്റർ','रजिस्टर','ರಿಜಿಸ್ಟರ್','রেজিস্টার','રજિસ્ટર']],
  ['Qty',['அளவு','పరిమాణం','എണ്ണം','मात्रा','ಪ್ರಮಾಣ','পরিমাণ','જથ્થો']],
  ['Milk bread loaf',['மில்க் பிரெட் லோஃப்','మిల్క్ బ్రెడ్ లోఫ్','മിൽക്ക് ബ്രെഡ് ലോഫ്','मिल्क ब्रेड लोफ','ಮಿಲ್ಕ್ ಬ್ರೆಡ್ ಲೋಫ್','মিল্ক ব্রেড লোফ','મિલ્ક બ્રેડ લોફ']],
  ['Multigrain loaf',[undefined,undefined,undefined,undefined,undefined,undefined,'મલ્ટિગ્રેન લોફ']],
  ['Filter coffee',[undefined,undefined,undefined,'फ़िल्टर कॉफ़ी',undefined,undefined,undefined]],
  ['Mint lime soda',[undefined,undefined,undefined,undefined,undefined,'পুদিনা লাইম সোডা','ફુદીનો લાઈમ સોડા']],
  ['Medu vada',[undefined,'మెదు వడ','മെദു വട',undefined,undefined,undefined,undefined]],
  ['Onion uttapam',[undefined,undefined,'ഉള്ളി ഉത്തപ്പം',undefined,undefined,undefined,undefined]],
  ['Masala fries',['மசாலா ஃப்ரைஸ்','మసాలా ఫ్రైస్','മസാല ഫ്രൈസ്',undefined,undefined,'মসলা ফ্রাইস',undefined]],
  ['Register language',['கவுண்டர் மொழி','కౌంటర్ భాష','കൗണ്ടർ ഭാഷ','काउंटर भाषा','ರಿಜಿಸ್ಟರ್ ಭಾಷೆ','রেজিস্টারের ভাষা','રજિસ્ટરની ભાષા']]
]);
const brandNames=new Set(['Eromart','EROMART','Eromart POS','Eromart Quickbill','Quickbill','Quick bill','UPI','GST','GSTIN','FSSAI','MRP','POS','WhatsApp']);
const localeKeys=[...locales.keys()].slice(1);

export function registerLanguage() {
  const saved=localStorage.getItem('eromart.register.language');
  return locales.has(saved)?saved:'en';
}
export const translate=(text,language)=>brandNames.has(text)?text:(reviewed.has(text)?reviewed.get(text)[localeKeys.indexOf(language)]:undefined) ?? messages.get(text)?.get(language) ?? catalog[language]?.[text] ?? sampleRetailLocale.get(text)?.[localeKeys.indexOf(language)] ?? text;
export const productSearchNames=(product)=>[product.name,product.printName,product.print,product.id,product.barcode,...Object.values(product.names??{}),...localeKeys.map(language=>translate(product.name,language))];

export function translateDisplay(text,language) {
  if(!language||language==='en'||!text?.trim())return text;
  const match=/^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const source=match[2];
  const namedQuantity=/^(.+?)(\s*×\s*\d+)$/.exec(source);
  if(namedQuantity){const name=translate(namedQuantity[1],language);if(name!==namedQuantity[1])return match[1]+name+' × '+namedQuantity[2].split('×')[1].trim()+match[3];}
  const direct=translate(source,language);
  if(direct!==source)return match[1]+direct+match[3];
  const showing=/^Showing (\d+[–-]\d+) of (\d+)(?: (\w+))?$/.exec(source);
  if(showing)return match[1]+[translate('Showing',language),showing[1],translate('of',language),showing[2],showing[3]?translate(showing[3],language):''].filter(Boolean).join(' ')+match[3];
  const page=/^Page (\d+) of (\d+)$/.exec(source);
  if(page)return match[1]+[translate('Page',language),page[1],translate('of',language),page[2]].join(' ')+match[3];
  const tax=/^Tax \(([^)]+)\)$/.exec(source);
  if(tax)return match[1]+translate('Tax',language)+' ('+tax[1]+')'+match[3];
  const average=/^Average (₹[\d,.]+)$/.exec(source);
  if(average)return match[1]+translate('Average',language)+' '+average[1]+match[3];
  const action=/^(Add|Decrease|Increase|Unit price for|Note for) (.+?)( \(₹\))?$/.exec(source);
  if(action)return match[1]+translate(action[1],language)+' '+translate(action[2],language)+(action[3]||'')+match[3];
  const arrow=/^(.+) ([↑↕])$/.exec(source);
  if(arrow){const label=translate(arrow[1],language);if(label!==arrow[1])return match[1]+label+' '+arrow[2]+match[3];}
  const count=/^(\d+) (open bills?|low-stock items?)$/.exec(source);
  if(count)return match[1]+count[1]+' '+translate(count[2],language)+match[3];
  const quantity=/^(\d+)\s+(.+)$/.exec(source);
  if(quantity){const part=translate(quantity[2],language);if(part!==quantity[2])return match[1]+quantity[1]+' '+part+match[3];}
  const numbered=/^(.+?)\s+(\d+)$/.exec(source);
  if(numbered){const part=translate(numbered[1],language);if(part!==numbered[1])return match[1]+part+' '+numbered[2]+match[3];}
  const paired=source.split(/\s*·\s*/);
  if(paired.length===2){const parts=paired.map(part=>translate(part,language));if(parts.some((part,index)=>part!==paired[index]))return match[1]+parts.join(' · ')+match[3];}
  return text;
}

const originalText=new WeakMap(),originalAttributes=new WeakMap(),observedRoots=new WeakSet();
let observer,languageSource=registerLanguage;
const attributeNames=['aria-label','title','placeholder','alt'];
function localizeNode(node,language) {
  if(node.nodeType===Node.TEXT_NODE){
    if(node.parentElement?.closest('[translate="no"], [data-l10n-skip]'))return;
    const current=node.nodeValue,previous=originalText.get(node);
    const source=previous&&current===previous.translation?previous.source:current;
    const translation=translateDisplay(source,language);
    originalText.set(node,{source,translation});
    if(translation!==current)node.nodeValue=translation;
    return;
  }
  if(node.nodeType!==Node.ELEMENT_NODE&&node.nodeType!==Node.DOCUMENT_FRAGMENT_NODE)return;
  if(node.nodeType===Node.ELEMENT_NODE){
    if(node.closest('[translate="no"], [data-l10n-skip]')||['SCRIPT','STYLE','NOSCRIPT','CODE','PRE','TEXTAREA'].includes(node.tagName))return;
    if(node.tagName==='OPTION'&&node.parentElement?.id==='ss-language')return;
    // Options without a value attribute use their displayed text as the submitted value.
    // Keep the original key stable when the visible label changes language.
    if(node.tagName==='OPTION'&&!node.hasAttribute('value'))node.value=node.textContent.trim();
    let saved=originalAttributes.get(node);
    if(!saved){saved=new Map();originalAttributes.set(node,saved);}
    for(const name of attributeNames){
      if(!node.hasAttribute(name))continue;
      const current=node.getAttribute(name),previous=saved.get(name);
      const source=previous&&current===previous.translation?previous.source:current;
      const translation=translateDisplay(source,language);
      saved.set(name,{source,translation});
      if(translation!==current)node.setAttribute(name,translation);
    }
    if(node.shadowRoot){observeRoot(node.shadowRoot);localizeNode(node.shadowRoot,language);}
  }
  for(const child of node.childNodes)localizeNode(child,language);
}
function observeRoot(root){
  if(observedRoots.has(root))return;
  observedRoots.add(root);
  observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:attributeNames});
}
export function localizeInterface(root=document.body,language=languageSource()) {
  const selected=locales.has(language)?language:'en';
  document.documentElement.lang=selected+'-IN';
  localizeNode(root,selected);
}
export function observeInterface(getLanguage=registerLanguage) {
  languageSource=getLanguage;
  if(!observer){
    observer=new MutationObserver(records=>{
      const changed=new Set();
      for(const record of records){
        if(record.type==='childList')for(const child of record.addedNodes)changed.add(child);
        else changed.add(record.target);
      }
      const language=languageSource();
      for(const node of changed)localizeNode(node,language);
    });
  }
  observeRoot(document.body);
  localizeInterface();
}
