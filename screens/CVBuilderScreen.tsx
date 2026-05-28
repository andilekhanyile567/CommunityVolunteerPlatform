// screens/CVBuilderScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { auth, db } from '../firebaseConfig';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Print from 'expo-print';
import { savePdfDocument } from '../utils/savePdf';


type EducationEntry = {
  id: string;
  degree: string;
  institution: string;
  year: string;
  grade: string; // e.g., "A", "85%", "GPA 3.8", "Distinction"
};

type ExperienceEntry = {
  id: string;
  title: string;
  organization: string;
  date: string;
  description: string;
};

type LanguageEntry = {
  id: string;
  name: string;
  level: string; // e.g., "Native", "Fluent", "Intermediate", "Basic"
};

type CertificationEntry = {
  id: string;
  name: string;
  issuer: string;
  year: string;
};

type AwardEntry = {
  id: string;
  title: string;
  issuer: string;
  year: string;
};

const TIP_MESSAGES: Record<string, string> = {
  summary: 'Write a short, powerful paragraph about your passion for volunteering and the impact you want to make.',
  skills: 'List the skills you’ve gained from volunteering. These can be technical, soft, or leadership skills.',
  experience: 'Describe your volunteering roles. Mention the organisation, your responsibilities, and any achievements.',
  education: 'Add your qualifications, including degrees, diplomas, or certificates. Include grades/GPA if relevant.',
};

export default function CVBuilderScreen({ onClose }: { onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeSection, setActiveSection] = useState<'summary' | 'skills' | 'experience' | 'education' | 'additional' | 'finish'>('summary');

  // Profile
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');

  // Sections
  const [summary, setSummary] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [customSkill, setCustomSkill] = useState('');
  const [experience, setExperience] = useState<ExperienceEntry[]>([]);
  const [education, setEducation] = useState<EducationEntry[]>([]);
  const [languages, setLanguages] = useState<LanguageEntry[]>([]);
  const [certifications, setCertifications] = useState<CertificationEntry[]>([]);
  const [awards, setAwards] = useState<AwardEntry[]>([]);

  // UI state for adding new items
  const [newLangName, setNewLangName] = useState('');
  const [newLangLevel, setNewLangLevel] = useState('Fluent');
  const [newCertName, setNewCertName] = useState('');
  const [newCertIssuer, setNewCertIssuer] = useState('');
  const [newCertYear, setNewCertYear] = useState('');
  const [newAwardTitle, setNewAwardTitle] = useState('');
  const [newAwardIssuer, setNewAwardIssuer] = useState('');
  const [newAwardYear, setNewAwardYear] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      if (!auth.currentUser) return;
      try {
        const userSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        const user = userSnap.data();
        if (user) {
          setFullName(user.displayName || '');
          setEmail(auth.currentUser.email || '');
          setPhone(user.phoneNumber || '');
          setLocation(`${user.location?.city || ''}, ${user.location?.province || ''}`);
          setSummary(user.bio || '');
          setSkills(user.skills || []);
          // Convert old single education string to array if exists
          if (user.education && typeof user.education === 'string' && user.education.trim()) {
            setEducation([{
              id: Date.now().toString(),
              degree: user.education,
              institution: '',
              year: '',
              grade: '',
            }]);
          }
          // Optional: load existing CV data from Firestore if stored (not implemented here)
        }

        // Fetch completed applications for experience
        const appsQuery = query(
          collection(db, 'applications'),
          where('volunteerId', '==', auth.currentUser.uid),
          where('status', '==', 'completed')
        );
        const appsSnap = await getDocs(appsQuery);
        const apps = appsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const experiences: ExperienceEntry[] = apps.map((app: any) => ({
          id: app.id,
          title: app.opportunityTitle || 'Volunteer Role',
          organization: app.organizationName || 'Organization',
          date: app.appliedAt?.toDate?.().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) || '',
          description: '',
        }));
        setExperience(experiences);
      } catch (error) {
        console.error('Error fetching CV data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // ---- Skills ----
  const addSkill = () => {
    if (customSkill.trim() && !skills.includes(customSkill.trim())) {
      setSkills(prev => [...prev, customSkill.trim()]);
      setCustomSkill('');
    }
  };
  const removeSkill = (skill: string) => {
    setSkills(prev => prev.filter(s => s !== skill));
  };

  // ---- Education ----
  const addEducation = () => {
    setEducation(prev => [...prev, {
      id: Date.now().toString(),
      degree: '',
      institution: '',
      year: '',
      grade: '',
    }]);
  };
  const updateEducation = (id: string, field: keyof EducationEntry, value: string) => {
    setEducation(prev => prev.map(edu => edu.id === id ? { ...edu, [field]: value } : edu));
  };
  const removeEducation = (id: string) => {
    setEducation(prev => prev.filter(edu => edu.id !== id));
  };

  // ---- Experience ----
  const updateExperience = (id: string, field: keyof ExperienceEntry, value: string) => {
    setExperience(prev => prev.map(exp => exp.id === id ? { ...exp, [field]: value } : exp));
  };

  // ---- Languages ----
  const addLanguage = () => {
    if (newLangName.trim()) {
      setLanguages(prev => [...prev, {
        id: Date.now().toString(),
        name: newLangName.trim(),
        level: newLangLevel,
      }]);
      setNewLangName('');
      setNewLangLevel('Fluent');
    }
  };
  const removeLanguage = (id: string) => {
    setLanguages(prev => prev.filter(l => l.id !== id));
  };

  // ---- Certifications ----
  const addCertification = () => {
    if (newCertName.trim()) {
      setCertifications(prev => [...prev, {
        id: Date.now().toString(),
        name: newCertName.trim(),
        issuer: newCertIssuer.trim(),
        year: newCertYear.trim(),
      }]);
      setNewCertName('');
      setNewCertIssuer('');
      setNewCertYear('');
    }
  };
  const removeCertification = (id: string) => {
    setCertifications(prev => prev.filter(c => c.id !== id));
  };

  // ---- Awards ----
  const addAward = () => {
    if (newAwardTitle.trim()) {
      setAwards(prev => [...prev, {
        id: Date.now().toString(),
        title: newAwardTitle.trim(),
        issuer: newAwardIssuer.trim(),
        year: newAwardYear.trim(),
      }]);
      setNewAwardTitle('');
      setNewAwardIssuer('');
      setNewAwardYear('');
    }
  };
  const removeAward = (id: string) => {
    setAwards(prev => prev.filter(a => a.id !== id));
  };

  // ---- HTML generation (professional CV) ----
  const generateHTML = () => {
    const skillsList = skills.map(s => `<li>${escapeHtml(s)}</li>`).join('');

    const educationHtml = education.map(edu => `
      <div class="edu-entry">
        <div><strong>${escapeHtml(edu.degree)}</strong>${edu.institution ? `, ${escapeHtml(edu.institution)}` : ''}</div>
        <div class="edu-date">${escapeHtml(edu.year)}</div>
        ${edu.grade ? `<div class="edu-grade">Grade: ${escapeHtml(edu.grade)}</div>` : ''}
      </div>
    `).join('');

    const experienceHtml = experience.map(exp => `
      <div class="exp-entry">
        <div><strong>${escapeHtml(exp.title)}</strong> – ${escapeHtml(exp.organization)}</div>
        <div class="exp-date">${escapeHtml(exp.date)}</div>
        ${exp.description ? `<div class="exp-desc">${escapeHtml(exp.description).replace(/\n/g, '<br/>')}</div>` : ''}
      </div>
    `).join('');

    const languagesHtml = languages.map(lang => `
      <div class="lang-entry">
        <span><strong>${escapeHtml(lang.name)}</strong></span>
        <span class="lang-level">${escapeHtml(lang.level)}</span>
      </div>
    `).join('');

    const certificationsHtml = certifications.map(cert => `
      <div class="cert-entry">
        <div><strong>${escapeHtml(cert.name)}</strong>${cert.issuer ? ` – ${escapeHtml(cert.issuer)}` : ''}</div>
        <div class="cert-date">${escapeHtml(cert.year)}</div>
      </div>
    `).join('');

    const awardsHtml = awards.map(award => `
      <div class="award-entry">
        <div><strong>${escapeHtml(award.title)}</strong>${award.issuer ? ` – ${escapeHtml(award.issuer)}` : ''}</div>
        <div class="award-date">${escapeHtml(award.year)}</div>
      </div>
    `).join('');

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>CV - ${escapeHtml(fullName)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', 'Roboto', 'Helvetica Neue', sans-serif;
    background: #f5f5f5;
    padding: 40px;
  }
  .cv-container {
    max-width: 900px;
    margin: 0 auto;
    background: white;
    border-radius: 16px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.1);
    overflow: hidden;
  }
  .header {
    background: linear-gradient(135deg, #081411, #1F7A4D);
    padding: 32px 40px;
    color: white;
  }
  .name { font-size: 36px; font-weight: 700; margin-bottom: 8px; letter-spacing: -0.5px; }
  .contact { font-size: 14px; opacity: 0.85; display: flex; flex-wrap: wrap; gap: 20px; margin-top: 12px; }
  .contact div { display: flex; align-items: center; gap: 6px; }
  .content { padding: 32px 40px; }
  .section { margin-bottom: 28px; }
  .section-title {
    font-size: 20px;
    font-weight: 700;
    color: #1F7A4D;
    border-bottom: 3px solid #1F7A4D;
    padding-bottom: 6px;
    margin-bottom: 16px;
    display: inline-block;
  }
  .summary-text { font-size: 15px; line-height: 1.6; color: #333; }
  .skills-list { display: flex; flex-wrap: wrap; gap: 10px; list-style: none; padding: 0; }
  .skills-list li {
    background: #EEF6EF;
    padding: 6px 14px;
    border-radius: 30px;
    font-size: 14px;
    color: #081411;
    font-weight: 500;
  }
  .edu-entry, .exp-entry, .cert-entry, .award-entry, .lang-entry {
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #eee;
  }
  .edu-entry:last-child, .exp-entry:last-child, .cert-entry:last-child, .award-entry:last-child, .lang-entry:last-child {
    border-bottom: none;
  }
  .edu-date, .exp-date, .cert-date, .award-date {
    font-size: 13px;
    color: #888;
    margin-top: 4px;
  }
  .edu-grade {
    font-size: 13px;
    color: #1F7A4D;
    font-weight: 500;
    margin-top: 6px;
  }
  .exp-desc {
    font-size: 14px;
    color: #555;
    margin-top: 8px;
    line-height: 1.5;
  }
  .lang-entry {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .lang-level {
    font-size: 13px;
    color: #1F7A4D;
    font-weight: 500;
  }
  hr { margin: 20px 0; border: 0; height: 1px; background: #e0e0e0; }
  @media (max-width: 600px) {
    body { padding: 20px; }
    .header { padding: 24px; }
    .content { padding: 24px; }
    .name { font-size: 28px; }
  }
</style>
</head>
<body>
<div class="cv-container">
  <div class="header">
    <div class="name">${escapeHtml(fullName)}</div>
    <div class="contact">
      <div>📧 ${escapeHtml(email)}</div>
      <div>📞 ${escapeHtml(phone)}</div>
      <div>📍 ${escapeHtml(location)}</div>
    </div>
  </div>
  <div class="content">
    ${summary ? `
    <div class="section">
      <div class="section-title">Professional Summary</div>
      <div class="summary-text">${escapeHtml(summary).replace(/\n/g, '<br/>')}</div>
    </div>
    ` : ''}
    ${skills.length ? `
    <div class="section">
      <div class="section-title">Skills</div>
      <ul class="skills-list">${skillsList}</ul>
    </div>
    ` : ''}
    ${experience.length ? `
    <div class="section">
      <div class="section-title">Volunteering Experience</div>
      ${experienceHtml}
    </div>
    ` : ''}
    ${education.length ? `
    <div class="section">
      <div class="section-title">Education</div>
      ${educationHtml}
    </div>
    ` : ''}
    ${languages.length ? `
    <div class="section">
      <div class="section-title">Languages</div>
      ${languagesHtml}
    </div>
    ` : ''}
    ${certifications.length ? `
    <div class="section">
      <div class="section-title">Certifications</div>
      ${certificationsHtml}
    </div>
    ` : ''}
    ${awards.length ? `
    <div class="section">
      <div class="section-title">Awards & Recognition</div>
      ${awardsHtml}
    </div>
    ` : ''}
  </div>
</div>
</body>
</html>`;
  };

  const escapeHtml = (text: string) => {
    if (!text) return '';
    return text.replace(/[&<>]/g, function(m) {
      if (m === '&') return '&amp;';
      if (m === '<') return '&lt;';
      if (m === '>') return '&gt;';
      return m;
    });
  };

  // ---- Save PDF to Downloads (Android) or Share (iOS) ----
  const savePDF = async (uri: string, fileName: string) => {
    return savePdfDocument(uri, fileName, 'Save CV');
  };

  const handleExport = async () => {
    // Basic validation
    if (!fullName.trim()) {
      Alert.alert('Missing Name', 'Please enter your full name in the Summary section.');
      return;
    }
    setSaving(true);
    try {
      const html = generateHTML();
      const { uri } = await Print.printToFileAsync({ html });
      const fileName = `CV_${fullName.replace(/\s/g, '_')}.pdf`;
      await savePDF(uri, fileName);
      if (Platform.OS === 'android') {
        Alert.alert('CV Saved', `PDF saved to the folder you selected.`, [{ text: 'OK', onPress: onClose }]);
      } else {
        onClose();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const renderTip = (section: string) => (
    <View style={styles.tipBox}>
      <Ionicons name="bulb-outline" size={18} color="#FFB300" />
      <Text style={styles.tipText}>{TIP_MESSAGES[section]}</Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#081411', '#1F7A4D', '#D9A441']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Build Your CV</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll}>
        <View style={styles.tabRow}>
          {(['summary', 'skills', 'experience', 'education', 'additional', 'finish'] as const).map(section => (
            <TouchableOpacity
              key={section}
              style={[styles.tab, activeSection === section && styles.tabActive]}
              onPress={() => setActiveSection(section)}
            >
              <Text style={[styles.tabText, activeSection === section && styles.tabTextActive]}>
                {section === 'additional' ? '+ More' : section.charAt(0).toUpperCase() + section.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
        {/* SUMMARY SECTION */}
        {activeSection === 'summary' && (
          <View>
            {renderTip('summary')}
            <Text style={styles.label}>Full Name *</Text>
            <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Your full name" placeholderTextColor="#aaa" />
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email address" placeholderTextColor="#aaa" keyboardType="email-address" />
            <Text style={styles.label}>Phone</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="Phone number" placeholderTextColor="#aaa" keyboardType="phone-pad" />
            <Text style={styles.label}>Location</Text>
            <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="City, Province" placeholderTextColor="#aaa" />
            <Text style={styles.label}>Professional Summary</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={summary}
              onChangeText={setSummary}
              placeholder="Tell us about your passion for volunteering and the impact you want to make..."
              placeholderTextColor="#aaa"
              multiline
              numberOfLines={4}
            />
          </View>
        )}

        {/* SKILLS SECTION */}
        {activeSection === 'skills' && (
          <View>
            {renderTip('skills')}
            <Text style={styles.label}>Your Skills</Text>
            <View style={styles.chipRow}>
              {skills.map(skill => (
                <TouchableOpacity key={skill} style={styles.chip} onPress={() => removeSkill(skill)}>
                  <Text style={styles.chipText}>{skill}</Text>
                  <Ionicons name="close-circle" size={16} color="#1F7A4D" style={{ marginLeft: 6 }} />
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.addRow}>
              <TextInput
                style={[styles.input, styles.addInput]}
                value={customSkill}
                onChangeText={setCustomSkill}
                placeholder="Add a skill (e.g., Leadership, Event Planning)"
                placeholderTextColor="#aaa"
              />
              <TouchableOpacity style={styles.addBtn} onPress={addSkill}>
                <Ionicons name="add" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* EXPERIENCE SECTION */}
        {activeSection === 'experience' && (
          <View>
            {renderTip('experience')}
            {experience.map(exp => (
              <View key={exp.id} style={styles.expCard}>
                <Text style={styles.expTitle}>{exp.title}</Text>
                <Text style={styles.expOrg}>{exp.organization}</Text>
                <TextInput
                  style={[styles.input, styles.textAreaSmall]}
                  value={exp.description}
                  onChangeText={(text) => updateExperience(exp.id, 'description', text)}
                  placeholder="Describe your role, achievements, and what you learned..."
                  placeholderTextColor="#aaa"
                  multiline
                  numberOfLines={3}
                />
              </View>
            ))}
            {experience.length === 0 && (
              <View style={styles.emptyCard}>
                <Ionicons name="calendar-outline" size={32} color="#aaa" />
                <Text style={styles.emptyText}>No completed volunteering events yet.</Text>
                <Text style={styles.emptySub}>Complete events to auto‑fill experience.</Text>
              </View>
            )}
          </View>
        )}

        {/* EDUCATION SECTION (with grade) */}
        {activeSection === 'education' && (
          <View>
            {renderTip('education')}
            {education.map(edu => (
              <View key={edu.id} style={styles.eduCard}>
                <TouchableOpacity style={styles.removeEduBtn} onPress={() => removeEducation(edu.id)}>
                  <Ionicons name="trash-outline" size={18} color="#C62828" />
                </TouchableOpacity>
                <TextInput
                  style={styles.input}
                  value={edu.degree}
                  onChangeText={(text) => updateEducation(edu.id, 'degree', text)}
                  placeholder="Degree/Certificate (e.g., Bachelor of Social Work)"
                  placeholderTextColor="#aaa"
                />
                <TextInput
                  style={styles.input}
                  value={edu.institution}
                  onChangeText={(text) => updateEducation(edu.id, 'institution', text)}
                  placeholder="Institution (e.g., University of Cape Town)"
                  placeholderTextColor="#aaa"
                />
                <TextInput
                  style={styles.input}
                  value={edu.year}
                  onChangeText={(text) => updateEducation(edu.id, 'year', text)}
                  placeholder="Year (e.g., 2020–2024)"
                  placeholderTextColor="#aaa"
                />
                <TextInput
                  style={styles.input}
                  value={edu.grade}
                  onChangeText={(text) => updateEducation(edu.id, 'grade', text)}
                  placeholder="Grade / GPA / Result (e.g., 85%, Distinction, GPA 3.8)"
                  placeholderTextColor="#aaa"
                />
              </View>
            ))}
            <TouchableOpacity style={styles.addSectionBtn} onPress={addEducation}>
              <Ionicons name="add-circle-outline" size={20} color="#1F7A4D" />
              <Text style={styles.addSectionBtnText}>Add Education</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ADDITIONAL SECTION (Languages, Certifications, Awards) */}
        {activeSection === 'additional' && (
          <View>
            {/* Languages */}
            <Text style={styles.sectionSubtitle}>Languages</Text>
            {languages.map(lang => (
              <View key={lang.id} style={styles.additionalItem}>
                <Text style={styles.additionalItemText}>{lang.name} – {lang.level}</Text>
                <TouchableOpacity onPress={() => removeLanguage(lang.id)}>
                  <Ionicons name="close-circle" size={20} color="#C62828" />
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.addRow}>
              <TextInput
                style={[styles.input, { flex: 2 }]}
                value={newLangName}
                onChangeText={setNewLangName}
                placeholder="Language (e.g., Zulu)"
                placeholderTextColor="#aaa"
              />
              <TextInput
                style={[styles.input, { flex: 1.5, marginHorizontal: 8 }]}
                value={newLangLevel}
                onChangeText={setNewLangLevel}
                placeholder="Level"
                placeholderTextColor="#aaa"
              />
              <TouchableOpacity style={styles.addBtn} onPress={addLanguage}>
                <Ionicons name="add" size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Certifications */}
            <Text style={[styles.sectionSubtitle, { marginTop: 24 }]}>Certifications</Text>
            {certifications.map(cert => (
              <View key={cert.id} style={styles.additionalItem}>
                <Text style={styles.additionalItemText}>{cert.name} {cert.issuer ? `(${cert.issuer})` : ''} {cert.year}</Text>
                <TouchableOpacity onPress={() => removeCertification(cert.id)}>
                  <Ionicons name="close-circle" size={20} color="#C62828" />
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.gapRow}>
              <TextInput
                style={[styles.input, { flex: 2 }]}
                value={newCertName}
                onChangeText={setNewCertName}
                placeholder="Certification name"
                placeholderTextColor="#aaa"
              />
              <TextInput
                style={[styles.input, { flex: 1.5, marginHorizontal: 8 }]}
                value={newCertIssuer}
                onChangeText={setNewCertIssuer}
                placeholder="Issuer"
                placeholderTextColor="#aaa"
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={newCertYear}
                onChangeText={setNewCertYear}
                placeholder="Year"
                placeholderTextColor="#aaa"
              />
              <TouchableOpacity style={styles.addBtn} onPress={addCertification}>
                <Ionicons name="add" size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Awards */}
            <Text style={[styles.sectionSubtitle, { marginTop: 24 }]}>Awards & Recognition</Text>
            {awards.map(award => (
              <View key={award.id} style={styles.additionalItem}>
                <Text style={styles.additionalItemText}>{award.title} {award.issuer ? `– ${award.issuer}` : ''} {award.year}</Text>
                <TouchableOpacity onPress={() => removeAward(award.id)}>
                  <Ionicons name="close-circle" size={20} color="#C62828" />
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.gapRow}>
              <TextInput
                style={[styles.input, { flex: 2 }]}
                value={newAwardTitle}
                onChangeText={setNewAwardTitle}
                placeholder="Award title"
                placeholderTextColor="#aaa"
              />
              <TextInput
                style={[styles.input, { flex: 1.5, marginHorizontal: 8 }]}
                value={newAwardIssuer}
                onChangeText={setNewAwardIssuer}
                placeholder="Issuer"
                placeholderTextColor="#aaa"
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={newAwardYear}
                onChangeText={setNewAwardYear}
                placeholder="Year"
                placeholderTextColor="#aaa"
              />
              <TouchableOpacity style={styles.addBtn} onPress={addAward}>
                <Ionicons name="add" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* FINISH SECTION */}
        {activeSection === 'finish' && (
          <View style={styles.finishContainer}>
            <LinearGradient
              colors={['#EEF6EF', '#C8E6C9']}
              style={styles.finishIconCircle}
            >
              <Ionicons name="document-text-outline" size={48} color="#1F7A4D" />
            </LinearGradient>
            <Text style={styles.finishTitle}>Your CV is ready!</Text>
            <Text style={styles.finishSubtitle}>Review all sections above, then export as a beautifully formatted PDF.</Text>
            <TouchableOpacity style={styles.exportBtn} onPress={handleExport} disabled={saving}>
              <LinearGradient
                colors={saving ? ['#aaa', '#888'] : ['#1F7A4D', '#081411']}
                style={styles.exportGradient}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="download-outline" size={20} color="#fff" />
                    <Text style={styles.exportBtnText}>Generate & Save CV (PDF)</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: '#081411',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  tabScroll: { flexGrow: 0, marginTop: 12 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    borderRadius: 30,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 25,
  },
  tabActive: { backgroundColor: '#1F7A4D' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#555' },
  tabTextActive: { color: '#fff' },
  body: { flex: 1 },
  bodyContent: { padding: 20, paddingBottom: 40 },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8E1',
    borderRadius: 16,
    padding: 14,
    marginBottom: 24,
    borderLeftWidth: 4,
    borderLeftColor: '#FFB300',
  },
  tipText: { flex: 1, marginLeft: 10, fontSize: 13, color: '#795548', lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 6, marginTop: 16 },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 14,
    padding: 14,
    fontSize: 15,
    color: '#1a1a1a',
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  textAreaSmall: { minHeight: 80, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF6EF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 30,
  },
  chipText: { fontSize: 14, fontWeight: '600', color: '#1F7A4D' },
  addRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  addInput: { flex: 1, marginBottom: 0, marginRight: 12 },
  addBtn: {
    backgroundColor: '#1F7A4D',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  gapRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 },
  expCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  expTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
  expOrg: { fontSize: 14, color: '#1F7A4D', marginTop: 2, fontWeight: '500' },
  eduCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  removeEduBtn: { position: 'absolute', top: 12, right: 12, zIndex: 1, padding: 4 },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 32,
    marginTop: 20,
  },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#888', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#aaa', marginTop: 4 },
  addSectionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#EEF6EF',
    borderRadius: 30,
    marginTop: 8,
    gap: 8,
  },
  addSectionBtnText: { fontSize: 14, fontWeight: '600', color: '#1F7A4D' },
  sectionSubtitle: { fontSize: 18, fontWeight: '700', color: '#081411', marginBottom: 12, marginTop: 8 },
  additionalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  additionalItemText: { fontSize: 14, color: '#333', flex: 1 },
  finishContainer: { alignItems: 'center', paddingTop: 20 },
  finishIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  finishTitle: { fontSize: 24, fontWeight: '800', color: '#1F7A4D', marginBottom: 8 },
  finishSubtitle: { fontSize: 15, color: '#666', textAlign: 'center', marginBottom: 32, lineHeight: 22 },
  exportBtn: {
    borderRadius: 40,
    overflow: 'hidden',
    width: '100%',
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  exportGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  exportBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
