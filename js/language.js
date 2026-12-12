(function () {
  const translations = {
    hi: {
      "booking.tag": "घर पर फिजियोथेरेपी बुक करें",
      "booking.title": "घर पर अपॉइंटमेंट तय करें",
      "booking.intro": "अपनी समस्या, पसंदीदा तारीख और समय चुनें और Noida या Delhi NCR में अपना पता दें।",
      "booking.stepProgress": ({ current, total, title }) => `चरण ${current}/${total}: ${title}`,
      "booking.step.contact": "संपर्क जानकारी",
      "booking.step.treatment": "समस्या और सेवा",
      "booking.step.visit": "तारीख और पता",
      "booking.step.review": "जाँचें और भेजें",
      "booking.next": "आगे",
      "booking.back": "वापस",
      "booking.review.name": "मरीज़",
      "booking.review.phone": "फोन",
      "booking.review.email": "ईमेल",
      "booking.review.problem": "सेवा / समस्या",
      "booking.review.date": "तारीख और समय",
      "booking.review.plan": "प्लान",
      "booking.review.address": "घर का पता",
      "booking.review.noPlan": "कोई प्लान नहीं चुना",
      "booking.statusLink": "पहले अनुरोध किया है? बुकिंग की स्थिति देखें",
      "booking.prepareLink": "विज़िट की तैयारी करें",
      "booking.name": "मरीज़ का नाम *",
      "booking.namePlaceholder": "मरीज़ का पूरा नाम लिखें",
      "booking.phone": "फोन / WhatsApp नंबर *",
      "booking.phonePlaceholder": "10 अंकों का मोबाइल या +91 नंबर",
      "booking.email": "बुकिंग अपडेट के लिए ईमेल *",
      "booking.emailHelp": "अनुरोध मिलने की पुष्टि और क्लिनिक के निर्णय का ईमेल मिलेगा; पक्की विज़िट से लगभग 24 घंटे पहले रिमाइंडर आएगा।",
      "booking.duration": "यह समस्या कितने समय से है? (वैकल्पिक)",
      "booking.duration.none": "बताना नहीं चाहते",
      "booking.duration.week": "1 सप्ताह से कम",
      "booking.duration.month": "1 से 4 सप्ताह",
      "booking.duration.long": "1 महीने से अधिक",
      "booking.duration.surgery": "सर्जरी या चोट के बाद",
      "booking.pain": "अभी दर्द का स्तर (वैकल्पिक)",
      "booking.painHelp": "यह जानकारी चिकित्सक के संदर्भ के लिए है, मेडिकल आकलन नहीं।",
      "booking.pain.none": "बताना नहीं चाहते",
      "booking.pain.none0": "0 — दर्द नहीं",
      "booking.pain.mild": "1–3 — हल्का",
      "booking.pain.moderate": "4–6 — मध्यम",
      "booking.pain.severe": "7–10 — तेज़",
      "booking.problem": "समस्या / आवश्यक सेवा *",
      "booking.problem.neck": "गर्दन और पीठ का दर्द",
      "booking.problem.knee": "घुटने और कंधे का दर्द",
      "booking.problem.shoulder": "फ्रोजन शोल्डर",
      "booking.problem.surgery": "सर्जरी के बाद रिहैबिलिटेशन (TKR, THR)",
      "booking.problem.orthopaedic": "ऑर्थोपेडिक रिहैबिलिटेशन",
      "booking.problem.neuro": "न्यूरोलॉजिकल रिहैबिलिटेशन",
      "booking.problem.cupping": "कपिंग और मैनुअल थेरेपी",
      "booking.problem.geriatric": "एर्गोनॉमिक और वरिष्ठ नागरिकों की देखभाल",
      "booking.problem.other": "अन्य",
      "booking.otherPlaceholder": "अन्य समस्या या ज़रूरत लिखें",
      "booking.date": "पसंदीदा तारीख *",
      "booking.slot": "उपलब्ध समय *",
      "booking.slotFirst": "पहले तारीख चुनें",
      "booking.plan": "प्लान चुनें",
      "booking.planOptional": "प्लान चुनें (वैकल्पिक)",
      "booking.planOther": "अन्य",
      "booking.customPlan": "कस्टम प्लान या सेशन की संख्या लिखें",
      "booking.address": "Noida / Delhi NCR का घर का पता *",
      "booking.city.noida": "Noida",
      "booking.city.delhi": "Delhi",
      "booking.location": "वर्तमान लोकेशन इस्तेमाल करें",
      "booking.locationPlaceholder": "मकान / फ्लैट नंबर, सेक्टर / कॉलोनी, लैंडमार्क, Noida या Delhi",
      "booking.consent": "मैं इस विज़िट की व्यवस्था के लिए अपना नाम, फोन, ईमेल, चुनी हुई स्वास्थ्य समस्या, वैकल्पिक दर्द की जानकारी और पता क्लिनिक के साथ साझा करने की सहमति देता/देती हूँ। बुकिंग की जानकारी क्लिनिक की निजी स्प्रेडशीट में रखी जाएगी; अनुरोध मिलने की पुष्टि और क्लिनिक के निर्णय का ईमेल मिलेगा। पक्की विज़िट से लगभग 24 घंटे पहले रिमाइंडर ईमेल आएगा। रद्द या रीशेड्यूल अनुरोध और मेरा ईमेल क्लिनिक की समीक्षा के लिए सेव होंगे; अनुरोध की रसीद ईमेल से भेजी जाएगी और क्लिनिक की कार्रवाई तक मौजूदा बुकिंग नहीं बदलेगी। मैप/GPS की लोकेशन Google Maps और OpenStreetMap को भेजी जा सकती है। ज़रूरत से ज़्यादा स्वास्थ्य जानकारी न दें।",
      "booking.privacy": "गोपनीयता सूचना पढ़ें",
      "booking.hold": "चुना गया समय क्लिनिक की समीक्षा के दौरान अधिकतम 60 मिनट के लिए रोका जाता है। क्लिनिक की मंज़ूरी और ईमेल मिलने के बाद ही अपॉइंटमेंट पक्का होगा। वेबसाइट भुगतान नहीं लेती; भुगतान और रद्द करने की शर्तें क्लिनिक से पूछें।",
      "booking.submit": "अपॉइंटमेंट का अनुरोध भेजें",
      "booking.scheduleUnavailable": "ऑनलाइन समय-सारणी अभी उपलब्ध नहीं है। कृपया क्लिनिक को फोन करें।",
      "booking.online": "इंटरनेट कनेक्शन वापस आ गया है। अब आप अनुरोध जारी रख सकते हैं।",
      "booking.chooseDate": "उपलब्ध समय देखने के लिए तारीख चुनें।",
      "booking.checking": "समय-सारणी देखी जा रही है...",
      "booking.available": (count) => `${count} समय ${count === 1 ? "उपलब्ध है" : "उपलब्ध हैं"}। चुना गया समय क्लिनिक की मंज़ूरी तक अधिकतम 60 मिनट के लिए रोका जाएगा।`,
      "booking.noneAvailable": "इस तारीख को कोई समय उपलब्ध नहीं है। दूसरी तारीख चुनें या क्लिनिक को फोन करें।",
      "booking.nearbyTitle": "इन तारीखों में समय उपलब्ध है",
      "booking.nearbySlots": (count) => `${count} समय उपलब्ध`,
      "booking.availabilityError": "समय-सारणी नहीं देख सके। फिर कोशिश करें या क्लिनिक को फोन करें।",
      "booking.slotUnavailable": "यह समय अभी-अभी किसी और ने माँगा है। कोई दूसरा उपलब्ध समय चुनें।",
      "booking.slotSelect": "उपलब्ध समय चुनें",
      "booking.selectSlot": "अपॉइंटमेंट का अनुरोध भेजने से पहले उपलब्ध समय चुनें।",
      "booking.chooseProblem": "कम-से-कम एक सेवा या समस्या चुनें, या “अन्य” में लिखें।",
      "booking.phoneError": "10 अंकों का सही भारतीय मोबाइल नंबर लिखें; चाहें तो +91 जोड़ें।",
      "booking.received": "आपका अनुरोध क्लिनिक को भेज दिया गया है और रसीद ईमेल से भेजी गई है। चुना गया समय अधिकतम 60 मिनट तक रोका जाएगा। यह अपॉइंटमेंट की पुष्टि नहीं है; क्लिनिक की मंज़ूरी के बाद निर्णय का ईमेल मिलेगा।",
      "booking.receivedEmailError": "आपका अनुरोध सेव हो गया है, लेकिन क्लिनिक को ईमेल अलर्ट नहीं भेजा जा सका। कृपया फोन करके अनुरोध मिलने की पुष्टि करें।",
      "booking.receiptEmailError": "आपका अनुरोध सेव हो गया है, लेकिन रसीद ईमेल नहीं भेजा जा सका। बुकिंग ID संभालकर रखें और ज़रूरत हो तो क्लिनिक को फोन करें।",
      "booking.bothEmailError": "आपका अनुरोध सेव हो गया है, लेकिन दोनों ईमेल की पुष्टि नहीं हो सकी। बुकिंग ID संभालकर रखें और क्लिनिक को फोन करके पुष्टि करें।",
      "booking.reference": "बुकिंग ID",
      "booking.checkStatus": "बुकिंग की स्थिति देखें",
      "booking.requestFailed": "क्लिनिक की समय-सारणी से संपर्क नहीं हो सका। फिर कोशिश करें या फोन करें।",
      "booking.offline": "आप ऑफलाइन हैं। आपकी जानकारी फॉर्म में रहेगी; अनुरोध भेजने के लिए इंटरनेट से जुड़ें।",
      "service.back": "मुख्य पेज पर जाएँ",
      "service.label": "सेवा जानकारी",
      "service.title": "घर पर फिजियोथेरेपी सेवाएँ",
      "service.intro": "यहाँ घर पर उपलब्ध सेवाओं के बारे में सामान्य जानकारी है। Dr. Shashi Bhushan Kumar (PT), B.P.T, M.P.T (Neuro), आपकी ज़रूरत पर चर्चा करेंगे और तरीका सुझाने से पहले उपयुक्तता का आकलन करेंगे।",
      "service.notice": "नीचे दी गई जानकारी सामान्य है, निदान या नतीजे का वादा नहीं। विज़िट और समय क्लिनिक से पक्का करें; सेवा आपके पूरे पते पर निर्भर करती है।",
      "service.nav.neuro": "न्यूरोलॉजिकल",
      "service.nav.ortho": "ऑर्थोपेडिक",
      "service.nav.surgery": "सर्जरी के बाद",
      "service.nav.manual": "कपिंग और मैनुअल थेरेपी",
      "service.nav.geriatric": "वरिष्ठ नागरिकों की फिजियोथेरेपी",
      "service.nav.ergonomic": "एर्गोनॉमिक और घर की देखभाल",
      "service.alt.neuro": "न्यूरोलॉजिकल रिहैबिलिटेशन सेशन",
      "service.alt.ortho": "ऑर्थोपेडिक फिजियोथेरेपी सेशन",
      "service.alt.surgery": "सर्जरी के बाद फिजियोथेरेपी सेशन",
      "service.alt.manual": "कपिंग और मैनुअल थेरेपी के उपकरण",
      "service.alt.geriatric": "बुज़ुर्ग व्यक्ति के लिए घर पर फिजियोथेरेपी",
      "service.alt.ergonomic": "एर्गोनॉमिक आसन और गति संबंधी मार्गदर्शन",
      "service.neuro.tag": "चलने-फिरने और रोज़मर्रा के काम",
      "service.neuro.title": "न्यूरोलॉजिकल रिहैबिलिटेशन",
      "service.neuro.description": "स्ट्रोक के बाद या Parkinsonism, कमजोरी, संतुलन में बदलाव अथवा चलने में कठिनाई के लिए घर पर रिहैबिलिटेशन के बारे में पूछ सकते हैं। फिजियोथेरेपिस्ट पहले व्यक्ति की क्षमता, लक्ष्य, घर की व्यवस्था और चिकित्सा टीम की सलाह समझेंगे।",
      "service.neuro.sub": "विज़िट में किन बातों पर काम हो सकता है",
      "service.neuro.one": "मरीज़ के लिए उपयोगी उठने-बैठने और रोज़मर्रा की गतिविधियों का अभ्यास।",
      "service.neuro.two": "आकलन के अनुसार संतुलन, चलना, गतिशीलता या ताकत के अभ्यास।",
      "service.neuro.three": "मरीज़ की इच्छा पर, घर में अभ्यास के दौरान देखभाल करने वाले की भूमिका पर चर्चा।",
      "service.ortho.tag": "जोड़ और गति",
      "service.ortho.title": "ऑर्थोपेडिक रिहैबिलिटेशन",
      "service.ortho.description": "पीठ या गर्दन का दर्द, गठिया, फ्रोजन शोल्डर, जोड़ों में अकड़न और मांसपेशियों-जोड़ों से जुड़ी दूसरी समस्याओं पर क्लिनिक से चर्चा की जा सकती है। शुरुआत यह समझने से होती है कि गति कहाँ सीमित है और रोज़मर्रा के कामों पर उसका क्या असर पड़ता है।",
      "service.ortho.sub": "विज़िट में किन बातों पर काम हो सकता है",
      "service.ortho.one": "मरीज़ की ज़रूरत के अनुसार चुने गए गति और लचीलेपन के अभ्यास।",
      "service.ortho.two": "उपयुक्त होने पर धीरे-धीरे ताकत बढ़ाने और घर के अभ्यास की सलाह।",
      "service.ortho.three": "रोज़मर्रा की दिनचर्या से जुड़े आसन, शरीर की चाल या गतिविधियों पर सुझाव।",
      "service.surgery.tag": "ऑपरेशन के बाद रिकवरी",
      "service.surgery.title": "सर्जरी के बाद रिहैबिलिटेशन",
      "service.surgery.description": "TKR, THR, फ्रैक्चर या अन्य ऑर्थोपेडिक सर्जरी के बाद घर पर फिजियोथेरेपी के बारे में बात की जा सकती है। हर व्यक्ति की रिकवरी अलग होती है; डिस्चार्ज नोट या सर्जन के निर्देश हों तो साझा करें।",
      "service.surgery.sub": "विज़िट की योजना",
      "service.surgery.one": "अपनी चिकित्सा टीम द्वारा बताई गई गतिविधि सीमाएँ या सावधानियाँ बताएँ।",
      "service.surgery.two": "आपकी मौजूदा स्थिति के अनुसार उठने-बैठने, चलने और व्यायाम पर चर्चा करें।",
      "service.surgery.three": "इस वेबसाइट को सर्जन के निर्देश या मेडिकल फॉलो-अप का विकल्प न मानें।",
      "service.manual.tag": "वैकल्पिक हाथ से की जाने वाली तकनीकें",
      "service.manual.title": "कपिंग और मैनुअल थेरेपी",
      "service.manual.description": "कुछ समस्याओं में हाथ से की जाने वाली तकनीक या कपिंग पर चर्चा हो सकती है। ये सभी के लिए उपयुक्त नहीं हैं और हर योजना में ज़रूरी नहीं। उपचार से पहले उपयुक्तता जाँची जानी चाहिए और तरीका समझाया जाना चाहिए।",
      "service.manual.sub": "तकनीक चुनने से पहले",
      "service.manual.one": "अपनी स्वास्थ्य स्थिति और चिंताओं के बारे में फिजियोथेरेपिस्ट को बताएँ।",
      "service.manual.two": "तकनीक, विकल्प और उससे क्या अपेक्षा करें—इसके बारे में पूछें।",
      "service.manual.three": "सेशन से पहले या दौरान अपनी सहजता और पसंद बता सकते हैं।",
      "service.geriatric.tag": "रोज़मर्रा की गतिशीलता",
      "service.geriatric.title": "वरिष्ठ नागरिकों की फिजियोथेरेपी",
      "service.geriatric.description": "बुज़ुर्ग व्यक्ति या उनका परिवार ताकत, संतुलन, उठने-बैठने, चलने या घर में आने-जाने के लिए सहायता के बारे में पूछ सकते हैं। घर का आकलन करने से चिकित्सक को दिनचर्या और रोज़मर्रा के कामों की जगह समझने में मदद मिलती है।",
      "service.geriatric.sub": "विज़िट में किन बातों पर काम हो सकता है",
      "service.geriatric.one": "कुर्सी से उठना या घर में चलना जैसे ज़रूरी कामों का अभ्यास।",
      "service.geriatric.two": "व्यक्ति की क्षमता और लक्ष्य के अनुसार संतुलन और ताकत के अभ्यास।",
      "service.geriatric.three": "मरीज़ की इच्छा पर देखभाल करने वाले से चर्चा।",
      "service.ergonomic.tag": "आसन और रोज़मर्रा की दिनचर्या",
      "service.ergonomic.title": "एर्गोनॉमिक प्रशिक्षण और घर की देखभाल",
      "service.ergonomic.description": "आसन, काम की जगह की व्यवस्था या रोज़मर्रा की गतिविधियों में चलने-फिरने से जुड़ी व्यावहारिक सलाह के लिए पूछ सकते हैं। सुझाव आपकी काम और घर की दिनचर्या को ध्यान में रखकर दिए जा सकते हैं।",
      "service.ergonomic.sub": "विज़िट में किन बातों पर चर्चा हो सकती है",
      "service.ergonomic.one": "डेस्क या काम की जगह और आरामदायक बैठने की स्थिति की समीक्षा।",
      "service.ergonomic.two": "लंबे समय तक बैठने या खड़े रहने के बीच गति के विराम पर चर्चा।",
      "service.ergonomic.three": "उपयुक्त होने पर रोज़मर्रा के कामों के लिए शरीर की चाल का अभ्यास।",
      "service.prep.tag": "सरल चेकलिस्ट",
      "service.prep.title": "घर की विज़िट से पहले",
      "service.prep.intro": "थोड़ी तैयारी से विज़िट आसानी से शुरू हो सकती है। ये वैकल्पिक व्यावहारिक सुझाव हैं, मेडिकल ज़रूरतें नहीं।",
      "service.prep.one": "पहले से मौजूद रेफरल, डिस्चार्ज या जाँच के नोट पास रखें।",
      "service.prep.two": "यदि आपके लिए ठीक हो, तो ऐसी आरामदायक पोशाक पहनें जिसमें गतिविधि करना आसान हो।",
      "service.prep.three": "यदि संभव हो, तो कुर्सी या बिस्तर के पास थोड़ी साफ़ जगह रखें।",
      "service.prep.four": "यदि आपको मदद मिले, तो परिवार का सदस्य या देखभाल करने वाला बातचीत में शामिल हो सकता है।",
      "service.request.title": "घर की विज़िट का अनुरोध करें",
      "service.request.description": "अपॉइंटमेंट फॉर्म में समय चुनें और पता दें। क्लिनिक समय और सेवा क्षेत्र जाँचेगा। अनुरोध लंबित रहने पर चुना समय अधिकतम 60 मिनट तक रोका जाता है; क्लिनिक की मंज़ूरी और ईमेल मिलने के बाद ही विज़िट पक्की होगी।",
      "service.request.book": "अपॉइंटमेंट का अनुरोध करें",
      "service.request.call": "फोन करें: +91 95084 81837",
      "service.request.plans": "सेशन प्लान देखें",
      "service.privacy": "गोपनीयता सूचना",
      "service.home": "मुख्य पेज पर वापस जाएँ",
      "status.title": "बुकिंग की स्थिति देखें",
      "status.intro": "क्लिनिक के ईमेल में आए निजी स्थिति-लिंक पर क्लिक करें—स्थिति अपने-आप दिखेगी। या बुकिंग ID और अनुरोध में दिया ईमेल भरें। लिंक से केवल स्थिति, तारीख और समय दिखेंगे।",
      "status.id": "बुकिंग ID",
      "status.email": "अनुरोध में दिया ईमेल",
      "status.submit": "स्थिति देखें",
      "status.loading": "आपकी बुकिंग देखी जा रही है...",
      "status.notFound": "बुकिंग नहीं मिली। ID और अनुरोध में दिया ईमेल जाँचें।",
      "status.error": "बुकिंग नहीं देख सके। जानकारी जाँचें और फिर कोशिश करें।",
      "status.slotUnavailable": "यह समय अब उपलब्ध नहीं है। दूसरा समय चुनने के लिए नया अनुरोध भेजें।",
      "status.result": "बुकिंग अपडेट",
      "status.date": "तारीख",
      "status.time": "समय",
      "status.calendar": "पक्की विज़िट को Google Calendar में जोड़ें",
      "status.privacy": "गोपनीयता के लिए यहाँ आपका नाम, संपर्क, स्वास्थ्य जानकारी या पता नहीं दिखता। मदद के लिए:",
      "status.requestVisit": "विज़िट का अनुरोध करें",
      "status.pending": "आपका अनुरोध क्लिनिक की समीक्षा की प्रतीक्षा में है। यह अभी पक्का नहीं है।",
      "status.confirmed": "क्लिनिक ने आपकी अपॉइंटमेंट पक्की कर दी है।",
      "status.completed": "क्लिनिक ने आपका फिजियोथेरेपी सेशन पूरा दर्ज किया है। आशा है आपकी विज़िट अच्छी रही।",
      "status.declined": "क्लिनिक यह अनुरोध स्वीकार नहीं कर सका। दूसरा समय चुनने में मदद के लिए क्लिनिक से संपर्क करें।",
      "status.cancelled": "यह अपॉइंटमेंट रद्द कर दी गई है। दोबारा समय लेने के लिए क्लिनिक से संपर्क करें।",
      "status.expired": "पुष्टि से पहले अनुरोध का समय समाप्त हो गया। उपलब्ध समय चुनने के लिए नया अनुरोध भेजें।",
      "status.conflict": "उपलब्ध न रहने के कारण इस समय की पुष्टि नहीं हो सकी।",
      "status.unknown": "क्लिनिक ने इस बुकिंग की स्थिति अपडेट की है। मदद के लिए क्लिनिक से संपर्क करें।",
      "status.changeTitle": "रद्द करने या समय बदलने का अनुरोध",
      "status.changeIntro": "अपना अनुरोध भेजें और क्लिनिक की पुष्टि की प्रतीक्षा करें। अनुरोध मंज़ूर होने तक मौजूदा अपॉइंटमेंट नहीं बदलेगी।",
      "status.changeType": "आप क्या करना चाहते हैं?",
      "status.changeCancel": "रद्द करने का अनुरोध",
      "status.changeReschedule": "समय बदलने का अनुरोध",
      "status.changeEmail": "बुकिंग में दिया ईमेल",
      "status.changeDate": "नई पसंदीदा तारीख",
      "status.changeTime": "नया पसंदीदा समय",
      "status.changeSelectTime": "पसंदीदा समय चुनें",
      "status.changeConsent": "मैं समझता/समझती हूँ कि यह केवल अनुरोध है; मेरा ईमेल अनुरोध की समीक्षा के लिए सेव होगा और रसीद ईमेल भेजी जाएगी। क्लिनिक की पुष्टि तक मेरी मौजूदा बुकिंग नहीं बदलेगी।",
      "status.changeSubmit": "अनुरोध भेजें",
      "status.changeSending": "आपका अनुरोध भेजा जा रहा है...",
      "status.changePending": "इस बुकिंग के लिए पहले से एक अनुरोध लंबित है। क्लिनिक की प्रतिक्रिया की प्रतीक्षा करें।",
      "status.changeDone": "आपका अनुरोध क्लिनिक को भेज दिया गया है और रसीद ईमेल से भेजी गई है। मौजूदा बुकिंग अभी नहीं बदली है।",
      "status.changeDoneNoEmail": "आपका अनुरोध रिकॉर्ड हुआ है और आपको रसीद ईमेल भेजी गई है, लेकिन क्लिनिक को अलर्ट नहीं मिला होगा। कृपया फोन करके पुष्टि करें।",
      "status.changeReceiptError": "आपका अनुरोध क्लिनिक को भेजा गया है, लेकिन आपको रसीद ईमेल नहीं भेज सके। मौजूदा बुकिंग नहीं बदली है।",
      "status.changeBothEmailError": "आपका अनुरोध सेव हो गया है, लेकिन दोनों ईमेल की पुष्टि नहीं हो सकी। कृपया फोन करके क्लिनिक से पुष्टि करें।",
      "status.changeError": "अनुरोध भेजा नहीं जा सका। जानकारी जाँचें या क्लिनिक को फोन करें।"
    }
  };
  const originalText = new WeakMap();
  const originalPlaceholders = new WeakMap();
  const originalTitles = new WeakMap();
  const originalAlts = new WeakMap();
  let activeLanguage = "en";

  function getLanguage() {
    try {
      activeLanguage = localStorage.getItem("stepup-language") === "hi" ? "hi" : "en";
      return activeLanguage;
    } catch (error) {
      return activeLanguage;
    }
  }

  function text(key, values, fallback) {
    const language = getLanguage();
    const message = translations[language] && translations[language][key];
    if (typeof message === "function") return message(values);
    return message || fallback || key;
  }

  function applyLanguage(root) {
    const scope = root || document;
    const language = getLanguage();
    scope.querySelectorAll("[data-i18n]").forEach((element) => {
      if (!originalText.has(element)) originalText.set(element, element.textContent);
      element.textContent = language === "hi"
        ? text(element.dataset.i18n, undefined, originalText.get(element))
        : originalText.get(element);
    });
    scope.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      if (!originalPlaceholders.has(element)) originalPlaceholders.set(element, element.getAttribute("placeholder") || "");
      element.setAttribute("placeholder", language === "hi"
        ? text(element.dataset.i18nPlaceholder, undefined, originalPlaceholders.get(element))
        : originalPlaceholders.get(element));
    });
    scope.querySelectorAll("[data-i18n-title]").forEach((element) => {
      if (!originalTitles.has(element)) originalTitles.set(element, element.getAttribute("title") || "");
      element.setAttribute("title", language === "hi"
        ? text(element.dataset.i18nTitle, undefined, originalTitles.get(element))
        : originalTitles.get(element));
    });
    scope.querySelectorAll("[data-i18n-alt]").forEach((element) => {
      if (!originalAlts.has(element)) originalAlts.set(element, element.getAttribute("alt") || "");
      element.setAttribute("alt", language === "hi"
        ? text(element.dataset.i18nAlt, undefined, originalAlts.get(element))
        : originalAlts.get(element));
    });
    scope.querySelectorAll("[data-language-button]").forEach((button) => {
      const selected = button.dataset.languageButton === language;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("bg-teal-700", selected);
      button.classList.toggle("text-white", selected);
      button.classList.toggle("border-teal-600", selected);
    });
    if (scope === document) {
      const isStandaloneLocalizedPage = document.getElementById("bookingStatusLookupForm") ||
        document.getElementById("neurological");
      if (isStandaloneLocalizedPage) {
        document.documentElement.lang = language;
      } else {
        const appointment = document.getElementById("appointment");
        if (appointment) appointment.lang = language;
      }
    }
  }

  window.stepUpLanguage = getLanguage;
  window.stepUpText = text;
  window.setStepUpLanguage = function (language) {
    if (language !== "en" && language !== "hi") return;
    activeLanguage = language;
    try {
      localStorage.setItem("stepup-language", language);
    } catch (error) {
      // The language change still applies to this page when storage is unavailable.
    }
    applyLanguage(document);
    document.dispatchEvent(new CustomEvent("stepup-language-change", { detail: { language: language } }));
  };
  window.applyStepUpLanguage = applyLanguage;
  document.addEventListener("DOMContentLoaded", () => applyLanguage(document));
})();
