import { useState } from "react";
import { Languages } from "lucide-react";
import styles from "./borrower.module.css";

const guides = [
  ["en", "English", "A promise records a date and amount. There is no automatic debit. Check your activity for a receipt after payment. Use support to report an incorrect balance."],
  ["hi", "हिन्दी", "भुगतान का वादा करने पर सिर्फ़ तारीख और राशि दर्ज होती है। पैसे अपने आप नहीं कटते। भुगतान के बाद रसीद के लिए खाते की गतिविधि देखें। बकाया राशि गलत हो तो सहायता लें।"],
  ["mr", "मराठी", "पैसे भरण्याचे वचन दिल्यावर फक्त तारीख आणि रक्कम नोंदवली जाते. पैसे आपोआप कापले जात नाहीत. पैसे भरल्यावर पावतीसाठी खात्यातील व्यवहार पाहा. बाकी रक्कम चुकीची असल्यास मदत घ्या."],
  ["kn", "ಕನ್ನಡ", "ಪಾವತಿಯ ಭರವಸೆ ನೀಡಿದಾಗ ದಿನಾಂಕ ಮತ್ತು ಮೊತ್ತ ಮಾತ್ರ ದಾಖಲಾಗುತ್ತದೆ. ಹಣ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಡಿತವಾಗುವುದಿಲ್ಲ. ಪಾವತಿಯ ನಂತರ ರಸೀದಿಗಾಗಿ ಖಾತೆಯ ಚಟುವಟಿಕೆ ನೋಡಿ. ಬಾಕಿ ಮೊತ್ತ ತಪ್ಪಾಗಿದ್ದರೆ ಸಹಾಯ ಪಡೆಯಿರಿ."],
  ["gu", "ગુજરાતી", "ચુકવણીનું વચન આપવાથી માત્ર તારીખ અને રકમ નોંધાય છે. પૈસા આપમેળે કપાતા નથી. ચુકવણી પછી રસીદ માટે ખાતાની પ્રવૃત્તિ જુઓ. બાકી રકમ ખોટી હોય તો મદદ લો."],
] as const;

/** Translates the guide only. Account records stay in their original language. */
export function AccountGuide() {
  const [language, setLanguage] = useState("");
  const guide = guides.find(([code]) => code === language);
  return <div className={styles.guide}>
    <label><Languages size={17} aria-hidden="true" /> Account guide
      <select value={language} onChange={event => setLanguage(event.target.value)}>
        <option value="">Choose language</option>
        {guides.map(([code, name]) => <option key={code} lang={code} value={code}>{name}</option>)}
      </select>
    </label>
    <div aria-live="polite">{guide && <p lang={guide[0]}>{guide[2]}</p>}</div>
  </div>;
}
