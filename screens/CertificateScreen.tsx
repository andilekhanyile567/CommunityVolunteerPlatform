// screens/CertificateScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import * as Print from 'expo-print';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { savePdfDocument } from '../utils/savePdf';

interface CertificateScreenProps {
  onClose: () => void;
}

const C = {
  greenDark:  '#0D3B1E',
  greenMid:   '#1A6B3A',
  greenLight: '#2D9E58',
  greenXL:    '#4DC87A',
  gold:       '#C9A84C',
  goldLight:  '#F0D078',
  cream:      '#062E1C',
  surface:    '#FFFFFF',
  text:       '#1A1A1A',
  sub:        '#5A5A5A',
  muted:      '#999999',
  border:     'rgba(0,0,0,0.08)',
  greenSoft:  '#E8F7EE',
};

export default function CertificateScreen({ onClose }: CertificateScreenProps) {
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [stats, setStats] = useState<any>({});

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    if (!auth.currentUser) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        setUserData(data);
        setStats(data.stats || {});
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveCertificate = async (uri: string, fileName: string) => {
    return savePdfDocument(uri, fileName, 'Save Certificate');
  };

  const generateCertificate = async () => {
    setGenerating(true);
    try {
      const issuedDate = new Date().toLocaleDateString('en-ZA', {
        year: 'numeric', month: 'long', day: 'numeric',
      });
      const name = userData?.displayName || 'Volunteer';
      const hours = stats.totalHours || 0;
      const events = stats.completedOpportunities || 0;
      const people = stats.peopleHelped || 0;
      const co2 = stats.co2Offset || 0;
      const streak = stats.currentStreak || 0;
      const bestStreak = stats.longestStreak || 0;
      const points = stats.totalPoints || 0;
      const level = Math.floor(points / 1000) + 1;

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,900;1,700&family=DM+Sans:wght@300;400;500&display=swap');
  *{box-sizing:border-box;margin:0;padding:0;}
  html,body{width:100%;background:#F7F5EF;}
  .page{width:800px;margin:0 auto;padding:48px;background:#F7F5EF;font-family:'DM Sans',sans-serif;}
  .frame{background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 24px 64px rgba(13,59,30,0.18);position:relative;}
  .corner{position:absolute;width:80px;height:80px;}
  .corner svg{width:80px;height:80px;}
  .tl{top:0;left:0;}
  .tr{top:0;right:0;transform:scaleX(-1);}
  .bl{bottom:0;left:0;transform:scaleY(-1);}
  .br{bottom:0;right:0;transform:scale(-1);}
  .top-band{background:linear-gradient(90deg,#0D3B1E 0%,#1A6B3A 50%,#0D3B1E 100%);padding:28px 48px 24px;text-align:center;position:relative;overflow:hidden;}
  .top-band::before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(45deg,transparent,transparent 14px,rgba(255,255,255,0.03) 14px,rgba(255,255,255,0.03) 15px);}
  .org-name{font-family:'DM Sans',sans-serif;font-weight:300;font-size:11px;letter-spacing:4px;text-transform:uppercase;color:rgba(255,255,255,0.55);margin-bottom:10px;}
  .cert-title{font-family:'Playfair Display',serif;font-weight:900;font-size:34px;letter-spacing:1px;color:#ffffff;line-height:1.1;}
  .cert-title span{color:#F0D078;}
  .gold-line{width:60px;height:3px;background:linear-gradient(90deg,#C9A84C,#F0D078,#C9A84C);border-radius:2px;margin:14px auto 0;}
  .body{padding:42px 56px;}
  .presented{text-align:center;font-size:13px;font-weight:300;letter-spacing:3px;text-transform:uppercase;color:#999;margin-bottom:12px;}
  .recipient-name{font-family:'Playfair Display',serif;font-size:54px;font-weight:700;font-style:italic;color:#0D3B1E;text-align:center;line-height:1.05;margin-bottom:10px;}
  .recipient-desc{text-align:center;font-size:15px;font-weight:300;color:#5A5A5A;line-height:1.7;max-width:480px;margin:0 auto 36px;}
  .recipient-desc strong{font-weight:500;color:#0D3B1E;}
  .divider{display:flex;align-items:center;gap:16px;margin:0 0 36px;}
  .divider-line{flex:1;height:1px;background:linear-gradient(90deg,transparent,#C9A84C,transparent);}
  .divider-diamond{width:10px;height:10px;background:#C9A84C;transform:rotate(45deg);flex-shrink:0;}
  .stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:36px;}
  .stat-card{background:linear-gradient(145deg,#F0FFF6,#E8F7EE);border-radius:16px;padding:20px 12px;text-align:center;border:1px solid #B5EBD0;position:relative;overflow:hidden;}
  .stat-card::after{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,0.6),transparent);}
  .stat-num{font-family:'Playfair Display',serif;font-size:32px;font-weight:700;color:#1A6B3A;line-height:1;position:relative;z-index:1;}
  .stat-unit{font-size:14px;font-weight:400;}
  .stat-lbl{font-size:11px;font-weight:500;color:#2D9E58;text-transform:uppercase;letter-spacing:0.5px;margin-top:7px;position:relative;z-index:1;}
  .streak-row{background:linear-gradient(90deg,#0D3B1E,#1A6B3A,#0D3B1E);border-radius:14px;padding:16px 24px;display:flex;justify-content:space-between;align-items:center;margin-bottom:36px;}
  .streak-item{text-align:center;}
  .streak-val{font-family:'Playfair Display',serif;font-size:26px;font-weight:700;color:#F0D078;}
  .streak-lbl{font-size:11px;color:rgba(255,255,255,0.55);font-weight:300;letter-spacing:1px;text-transform:uppercase;margin-top:3px;}
  .streak-sep{width:1px;height:48px;background:rgba(255,255,255,0.15);}
  .declaration{font-size:13px;font-weight:300;color:#5A5A5A;text-align:center;line-height:1.8;max-width:500px;margin:0 auto 36px;}
  .declaration em{font-style:italic;color:#0D3B1E;font-weight:500;}
  .sig-row{display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;}
  .sig-block{text-align:center;min-width:160px;}
  .sig-line{height:1.5px;background:linear-gradient(90deg,transparent,#C9A84C,transparent);margin-bottom:8px;}
  .sig-name{font-family:'Playfair Display',serif;font-size:15px;font-weight:700;color:#0D3B1E;}
  .sig-role{font-size:11px;color:#999;font-weight:300;letter-spacing:0.5px;margin-top:2px;}
  .seal{width:80px;height:80px;border-radius:50%;border:3px solid #C9A84C;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 40% 40%,#FEF9EC,#F5E6B8);box-shadow:0 0 0 6px rgba(201,168,76,0.15);}
  .seal-star{font-size:22px;line-height:1;}
  .seal-text{font-size:7px;font-weight:500;color:#7A5C00;letter-spacing:1px;text-transform:uppercase;margin-top:2px;}
  .bottom-band{background:linear-gradient(90deg,#0D3B1E,#1A6B3A,#0D3B1E);padding:16px 48px;display:flex;justify-content:space-between;align-items:center;}
  .issue-date{font-size:11px;color:rgba(255,255,255,0.55);font-weight:300;letter-spacing:0.5px;}
  .cert-id{font-size:10px;color:rgba(255,255,255,0.35);font-family:monospace;}
  .tagline{font-size:11px;color:rgba(255,255,255,0.55);font-weight:300;letter-spacing:1px;text-transform:uppercase;}
</style>
</head>
<body>
<div class="page">
<div class="frame">
  <div class="corner tl"><svg viewBox="0 0 80 80"><path d="M0,0 L40,0 Q0,0 0,40 Z" fill="#F0D078" opacity="0.3"/><path d="M0,0 L28,0 Q0,0 0,28 Z" fill="#C9A84C" opacity="0.5"/><path d="M0,0 L14,0 Q0,0 0,14 Z" fill="#C9A84C"/></svg></div>
  <div class="corner tr"><svg viewBox="0 0 80 80"><path d="M0,0 L40,0 Q0,0 0,40 Z" fill="#F0D078" opacity="0.3"/><path d="M0,0 L28,0 Q0,0 0,28 Z" fill="#C9A84C" opacity="0.5"/><path d="M0,0 L14,0 Q0,0 0,14 Z" fill="#C9A84C"/></svg></div>
  <div class="corner bl"><svg viewBox="0 0 80 80"><path d="M0,0 L40,0 Q0,0 0,40 Z" fill="#F0D078" opacity="0.3"/><path d="M0,0 L28,0 Q0,0 0,28 Z" fill="#C9A84C" opacity="0.5"/><path d="M0,0 L14,0 Q0,0 0,14 Z" fill="#C9A84C"/></svg></div>
  <div class="corner br"><svg viewBox="0 0 80 80"><path d="M0,0 L40,0 Q0,0 0,40 Z" fill="#F0D078" opacity="0.3"/><path d="M0,0 L28,0 Q0,0 0,28 Z" fill="#C9A84C" opacity="0.5"/><path d="M0,0 L14,0 Q0,0 0,14 Z" fill="#C9A84C"/></svg></div>
  <div class="top-band">
    <div class="org-name">VolunteerConnect · South Africa</div>
    <div class="cert-title">Certificate of <span>Impact</span></div>
    <div class="gold-line"></div>
  </div>
  <div class="body">
    <div class="presented">This certificate is proudly presented to</div>
    <div class="recipient-name">${name}</div>
    <div class="recipient-desc">In recognition of <strong>${hours} hours</strong> of extraordinary volunteer service, unwavering dedication, and meaningful impact on the communities of South Africa.</div>
    <div class="divider"><div class="divider-line"></div><div class="divider-diamond"></div><div class="divider-line"></div></div>
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-num">${hours}<span class="stat-unit">h</span></div><div class="stat-lbl">Hours Served</div></div>
      <div class="stat-card"><div class="stat-num">${events}</div><div class="stat-lbl">Events Completed</div></div>
      <div class="stat-card"><div class="stat-num">${people}</div><div class="stat-lbl">Lives Touched</div></div>
      <div class="stat-card"><div class="stat-num">${co2}<span class="stat-unit">kg</span></div><div class="stat-lbl">CO₂ Offset</div></div>
    </div>
    <div class="streak-row">
      <div class="streak-item"><div class="streak-val">${streak}</div><div class="streak-lbl">Day Streak</div></div>
      <div class="streak-sep"></div>
      <div class="streak-item"><div class="streak-val">${bestStreak}</div><div class="streak-lbl">Longest Streak</div></div>
      <div class="streak-sep"></div>
      <div class="streak-item"><div class="streak-val">${points}</div><div class="streak-lbl">Impact Points</div></div>
      <div class="streak-sep"></div>
      <div class="streak-item"><div class="streak-val">Lvl ${level}</div><div class="streak-lbl">Volunteer Level</div></div>
    </div>
    <div class="declaration">Through dedication and compassion, <em>${name}</em> has demonstrated that one person's commitment truly can change the world — one act of service at a time.</div>
    <div class="divider"><div class="divider-line"></div><div class="divider-diamond"></div><div class="divider-line"></div></div>
    <div class="sig-row">
      <div class="sig-block"><div class="sig-line"></div><div class="sig-name">VolunteerConnect</div><div class="sig-role">Platform Director</div></div>
      <div class="seal"><div class="seal-star">★</div><div class="seal-text">Verified</div></div>
      <div class="sig-block"><div class="sig-line"></div><div class="sig-name">${name}</div><div class="sig-role">Volunteer</div></div>
    </div>
  </div>
  <div class="bottom-band">
    <div class="issue-date">Issued · ${issuedDate}</div>
    <div class="tagline">Making a difference · Every day</div>
    <div class="cert-id">VC-${Date.now().toString(36).toUpperCase()}</div>
  </div>
</div>
</div>
</body>
</html>`;

      const { uri } = await Print.printToFileAsync({ html, width: 800, height: 1100 });
      const fileName = `ImpactCertificate_${name.replace(/\s/g, '_')}.pdf`;
      await saveCertificate(uri, fileName);

      if (Platform.OS === 'android') {
        Alert.alert(
          'Certificate Saved',
          `PDF saved to the folder you selected.\n\nYou can access it via the Files app.`,
          [{ text: 'OK', onPress: () => onClose() }]
        );
      } else {
        // iOS: after share, the user dismisses the share sheet, we just close the screen
        onClose();
      }
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={C.greenMid} />
      </View>
    );
  }

  return (
    <View style={s.root}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <LinearGradient colors={[C.greenDark, C.greenMid]} style={s.header}>
          <View style={s.headerDecoCircle} />
          <View style={s.headerRow}>
            <TouchableOpacity onPress={onClose} style={s.backBtn}>
              <Ionicons name="arrow-back" size={18} color="#fff" />
            </TouchableOpacity>
            <Text style={s.headerTitle}>Impact Certificate</Text>
            <View style={{ width: 38 }} />
          </View>
        </LinearGradient>

        {/* Preview Card */}
        <View style={s.previewWrap}>
          <LinearGradient colors={[C.greenDark, C.greenMid, '#1A5C35']} style={s.certCard}>
            <View style={[s.cornerAccent, { top: 0, left: 0 }]} />
            <View style={[s.cornerAccent, { top: 0, right: 0, transform: [{ scaleX: -1 }] }]} />
            <View style={[s.cornerAccent, { bottom: 0, left: 0, transform: [{ scaleY: -1 }] }]} />
            <View style={[s.cornerAccent, { bottom: 0, right: 0, transform: [{ scale: -1 }] }]} />
            <Text style={s.certOrgLabel}>VolunteerConnect · South Africa</Text>
            <View style={s.goldBar} />
            <Text style={s.certMainTitle}>Certificate of</Text>
            <Text style={s.certAccentWord}>Impact</Text>
            <View style={s.goldRule} />
            <Text style={s.certPresented}>presented to</Text>
            <Text style={s.certName}>{userData?.displayName || 'Volunteer'}</Text>
            <View style={s.certStatsRow}>
              {[
                { val: stats.totalHours || 0, suf: 'h', lbl: 'Hours' },
                { val: stats.completedOpportunities || 0, suf: '', lbl: 'Events' },
                { val: stats.peopleHelped || 0, suf: '', lbl: 'Lives' },
                { val: stats.co2Offset || 0, suf: 'kg', lbl: 'CO₂' },
              ].map((item, idx) => (
                <View key={idx} style={[s.certStat, idx < 3 && s.certStatBorder]}>
                  <Text style={s.certStatVal}>{item.val}<Text style={s.certStatSuf}>{item.suf}</Text></Text>
                  <Text style={s.certStatLbl}>{item.lbl}</Text>
                </View>
              ))}
            </View>
            <View style={s.goldRule} />
            <Text style={s.certLevel}>Level {Math.floor((stats.totalPoints || 0) / 1000) + 1} Volunteer</Text>
          </LinearGradient>
        </View>

        {/* Info Block */}
        <View style={s.infoCard}>
          <Text style={s.infoTitle}>Your Achievement Summary</Text>
          {[
            { icon: 'time-outline', color: C.greenMid, label: 'Total Hours', value: `${stats.totalHours || 0} hours` },
            { icon: 'calendar-outline', color: C.greenMid, label: 'Events Completed', value: `${stats.completedOpportunities || 0}` },
            { icon: 'people-outline', color: C.greenMid, label: 'People Helped', value: `${stats.peopleHelped || 0}` },
            { icon: 'leaf-outline', color: C.greenMid, label: 'CO₂ Offset', value: `${stats.co2Offset || 0} kg` },
            { icon: 'flame-outline', color: '#E65100', label: 'Current Streak', value: `${stats.currentStreak || 0} days` },
            { icon: 'trophy-outline', color: C.gold, label: 'Impact Points', value: `${stats.totalPoints || 0} pts` },
          ].map((item, idx) => (
            <View key={idx} style={[s.statRow, idx < 5 && s.statRowBorder]}>
              <View style={[s.statIconWrap, { backgroundColor: item.color + '18' }]}>
                <Ionicons name={item.icon as any} size={18} color={item.color} />
              </View>
              <Text style={s.statLabel}>{item.label}</Text>
              <Text style={[s.statValue, { color: item.color }]}>{item.value}</Text>
            </View>
          ))}
        </View>

        {/* Note */}
        <View style={s.noteCard}>
          <Ionicons name="information-circle-outline" size={18} color={C.greenMid} />
          <Text style={s.noteText}>
            {Platform.OS === 'android'
              ? 'Your certificate will be saved directly to your Downloads folder.'
              : 'Tap "Save to Files" to choose where to save the PDF.'}
          </Text>
        </View>

        {/* Button */}
        <TouchableOpacity
          style={[s.generateBtn, generating && s.generateBtnDisabled]}
          onPress={generateCertificate}
          disabled={generating}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={generating ? ['#aaa', '#888'] : [C.greenLight, C.greenDark]}
            style={s.generateBtnGrad}
          >
            {generating ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="download-outline" size={20} color="#fff" />
                <Text style={s.generateBtnText}>Generate & Save Certificate</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
        <View style={{ height: 48 }} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.cream },
  header: {
    paddingTop: Platform.OS === 'ios' ? 60 : 48,
    paddingBottom: 28,
    paddingHorizontal: 22,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    position: 'relative',
  },
  headerDecoCircle: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.05)', top: -60, right: -40 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#fff', letterSpacing: -0.3 },
  previewWrap: { margin: 20, marginTop: -10 },
  certCard: { borderRadius: 24, padding: 28, alignItems: 'center', overflow: 'hidden', shadowColor: '#0D3B1E', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 24, elevation: 10 },
  cornerAccent: { position: 'absolute', width: 40, height: 40, borderTopWidth: 3, borderLeftWidth: 3, borderColor: C.gold, borderTopLeftRadius: 12 },
  certOrgLabel: { fontSize: 9, fontWeight: '300', letterSpacing: 3, textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)', marginBottom: 14 },
  goldBar: { width: 48, height: 2.5, backgroundColor: C.gold, borderRadius: 2, marginBottom: 14 },
  certMainTitle: { fontSize: 15, fontWeight: '300', color: 'rgba(255,255,255,0.7)', letterSpacing: 4, textTransform: 'uppercase', marginBottom: 2 },
  certAccentWord: { fontSize: 38, fontWeight: '800', color: C.goldLight, letterSpacing: 2, marginBottom: 12 },
  goldRule: { width: '70%', height: 1, backgroundColor: 'rgba(201,168,76,0.35)', marginVertical: 16 },
  certPresented: { fontSize: 10, fontWeight: '300', letterSpacing: 3, textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)', marginBottom: 6 },
  certName: { fontSize: 30, fontWeight: '700', color: '#fff', textAlign: 'center', marginBottom: 22, letterSpacing: -0.5 },
  certStatsRow: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 16, overflow: 'hidden', width: '100%', marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  certStat: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  certStatBorder: { borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.12)' },
  certStatVal: { fontSize: 20, fontWeight: '700', color: C.goldLight },
  certStatSuf: { fontSize: 12, fontWeight: '400' },
  certStatLbl: { fontSize: 9, color: 'rgba(255,255,255,0.45)', marginTop: 3, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  certLevel: { fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)', fontWeight: '300' },
  infoCard: { backgroundColor: C.surface, marginHorizontal: 20, marginTop: 6, borderRadius: 22, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 10, elevation: 3 },
  infoTitle: { fontSize: 17, fontWeight: '700', color: C.text, marginBottom: 16 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  statRowBorder: { borderBottomWidth: 1, borderBottomColor: C.border },
  statIconWrap: { width: 36, height: 36, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  statLabel: { flex: 1, fontSize: 14, color: C.sub, fontWeight: '400' },
  statValue: { fontSize: 15, fontWeight: '600' },
  noteCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: C.greenSoft, marginHorizontal: 20, marginTop: 12, borderRadius: 16, padding: 14 },
  noteText: { flex: 1, fontSize: 12, color: C.greenMid, lineHeight: 18, fontWeight: '400' },
  generateBtn: { marginHorizontal: 20, marginTop: 20, borderRadius: 20, overflow: 'hidden', shadowColor: C.greenDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  generateBtnDisabled: { opacity: 0.7 },
  generateBtnGrad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 18, paddingHorizontal: 28 },
  generateBtnText: { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
});
