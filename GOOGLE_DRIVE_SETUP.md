# ☁️ BijoyType Pro — Google Drive Zero-Database Login Setup Guide (৩ মিনিটে!)

এই সেটআপটা মাত্র **একবার** করলেই হবে — কোনো কার্ড, টাকা বা আলাদা ডাটাবেজ লাগবে না!
প্রতিটা স্টুডেন্ট নিজের Gmail দিয়ে লগইন করলে তার প্রগ্রেস (স্টার, WPM, Accuracy, XP) তার নিজের Google Drive-এর গোপন `appDataFolder`-এ (`bijoytype-progress.json`) সেভ থাকবে।

---

## ধাপ ১: ফ্রি Google Cloud প্রজেক্ট তৈরি
1. [Google Cloud Console](https://console.cloud.google.com/)-এ যাও এবং তোমার Gmail দিয়ে লগইন করো।
2. উপরের প্রজেক্ট ড্রপডাউন থেকে **New Project** ক্লিক করো → নাম দাও `BijoyType Pro` → **Create**।

## ধাপ ২: Google Drive API চালু করো
1. বামের মেনু থেকে **APIs & Services → Library** যাও।
2. `Google Drive API` সার্চ করে **Enable** ক্লিক করো।

## ধাপ ৩: OAuth Consent Screen সেটআপ
1. **APIs & Services → OAuth consent screen** (বা **Google Auth Platform → Branding / Audience**) যাও।
2. User Type: **External** সিলেক্ট করো।
3. App Name: `BijoyType Pro`, Support Email: তোমার Gmail দিয়ে Save করো।
4. **Scopes / Data Access**-এ গিয়ে নিচের নন-সেনসিটিভ স্কোপটি যোগ করো:
   - `https://www.googleapis.com/auth/drive.appdata`
5. **Test Users** (Testing মোডে থাকলে):
   - তাৎক্ষণিক টেস্ট ও ক্লাস চালানোর জন্য এখানে সর্বোচ্চ **১০০ জন স্টুডেন্টের Gmail** অ্যাড করতে পারো।
   - আর আনলিমিটেড স্টুডেন্টের জন্য অ্যাপটাকে পরে ফ্রি হোস্টিংয়ে (GitHub Pages / Netlify) তুলে একটা ছোট Privacy Policy পেজ দিয়ে **Publish / Brand Verification** সাবমিট করলে সবাই লগইন করতে পারবে (যেহেতু `drive.appdata` নন-সেনসিটিভ স্কোপ, তাই কোনো পেইড অডিট লাগবে না!)।

## ধাপ ৪: OAuth Client ID তৈরি
1. **Credentials → Create Credentials → OAuth client ID** ক্লিক করো।
2. Application type: **Web application**।
3. **Authorized JavaScript origins**-এ নিচের URL যোগ করো:
   - লোকাল ল্যাবের জন্য: `http://localhost:8765`
   - (পরে অনলাইনে হোস্ট করলে তোমার ডোমেইন, যেমন `https://yourname.github.io`)
   *(Authorized redirect URIs ফাঁকা রাখলেও চলবে!)*
4. **Create** ক্লিক করলেই একটা **Client ID** পাবে (দেখতে এমন: `1234567890-xxxx.apps.googleusercontent.com`)।

## ধাপ ৫: BijoyType Pro-তে Client ID বসাও
**দুইভাবে বসাতে পারো:**
- **দ্রুত উপায় (এক পিসির জন্য):** অ্যাপের উপরের **`Google লগইন`** বাটনে ক্লিক করে → সেটআপ বক্সে Client ID পেস্ট করে **সেভ** চাপো।
- **ল্যাবের সব পিসির জন্য স্থায়ী উপায় (Recommended):** `BijoyType_Pro/drive-sync.js` ফাইলের **১৬ নম্বর লাইনে** বসিয়ে সেভ করো:
  ```js
  const DEFAULT_GOOGLE_CLIENT_ID = 'তোমার-CLIENT-ID.apps.googleusercontent.com';
  ```
  এরপর ফোল্ডারটা যে পিসিতেই কপি করো না কেন, অটোমেটিক Google Login রেডি থাকবে!

---

## 🔒 নিরাপত্তা ও Shared Lab PC নিয়ম
- অ্যাপটি স্টুডেন্টের Google Drive-এর অন্য কোনো ফাইল বা ছবি দেখতে পারে না — শুধু নিজের `appDataFolder`-এর `bijoytype-progress.json` ফাইলটাই পড়তে/লিখতে পারে।
- ল্যাবে এক স্টুডেন্টের ক্লাস শেষ হলে উপরের নিজের নামের বাটনে ক্লিক করে **সাইন আউট** করবে — সাথে সাথে স্ক্রিন ক্লিয়ার হয়ে পরের স্টুডেন্টের জন্য রেডি হয়ে যাবে!
- ইন্টারনেট না থাকলে একই পপ-আপ থেকে **⬇️ প্রগ্রেস ডাউনলোড (.json)** ও **⬆️ ব্যাকআপ লোড (.json)** ব্যবহার করা যাবে।
