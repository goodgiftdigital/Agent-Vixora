import React, { useState } from 'react';

interface GoodgiftAgencyHubProps {
  themeMode?: 'light' | 'dark';
}

export const GoodgiftAgencyHub: React.FC<GoodgiftAgencyHubProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [activeTab, setActiveTab] = useState<'profile' | 'departments' | 'ethics' | 'comparison' | 'case-study' | 'planner'>('profile');

  // Interactive Campaign Planner state
  const [clientProduct, setClientProduct] = useState('Sparkle Cola (Carbonated Soft Drink)');
  const [targetAudience, setTargetAudience] = useState('Nigerian youth and young adults (ages 18-35)');
  const [campaignGoal, setCampaignGoal] = useState('Increase brand awareness and personal engagement through interactive naming');
  const [budgetTier, setBudgetTier] = useState<'Startup' | 'Growth' | 'Enterprise'>('Growth');
  const [generatedPlan, setGeneratedPlan] = useState<string | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);

  const handleGenerateCampaign = async () => {
    setIsGeneratingPlan(true);
    await new Promise(r => setTimeout(r, 1200));
    const plan = `GOODGIFT DIGITAL INTEGRATED ADVERTISING & PR CAMPAIGN STRATEGY
Client: ${clientProduct}
Target Audience: ${targetAudience}
Primary Objective: ${campaignGoal}
Budget Level: ${budgetTier}

1. SOCIAL MEDIA STRATEGY (Digital Marketing Dept):
- Platform Focus: Instagram & TikTok for short-form user-generated video content and creator influencer partnerships; X (Twitter) for real-time trending conversations and consumer engagement; WhatsApp Business for direct promotional messaging and prompt customer inquiries.
- Key Tactic: "Share a Smile Nigeria" personalized packaging initiative featuring popular local Nigerian names (e.g., Emeka, Aminat, Tunde, Chioma) on bottles and cans, encouraging consumers to share tagged photos online.

2. TELEVISION STRATEGY (Creative & Production Dept):
- Role: Introduce the campaign with high-impact audiovisual storytelling and emotional connection across national and regional TV networks, reaching broader audiences beyond digital platforms.
- Commercial Concept: Friends and families gathering in vibrant Nigerian social settings, celebrating milestones with personalized bottles.

3. PRINT & RETAIL ADVERTISING (Account & Client Service Dept):
- Role: Support campaigns through high-visibility newspaper placements (e.g., Punch, Vanguard) and strategic point-of-sale (POS) display materials in retail supermarkets and neighborhood stores across Lagos, Abuja, and Port Harcourt.

4. ETHICAL & REGULATORY COMPLIANCE (ARCON & NDPA):
- Strict adherence to the Advertising Regulatory Council of Nigeria (ARCON) Act 2022 and Nigeria Data Protection Act (NDPA) 2023.
- Beverage advertising safeguards: No irresponsible targeting of minors; no exaggerated health, popularity, or success claims resulting from soft drink consumption. Proper disclosure of sponsored influencer partnerships and rigorous client confidentiality.

5. CAMPAIGN EVALUATION METRICS:
- Digital: Reach, impressions, video views, hashtag shares, and redemptions of promotional offers.
- Offline: Retail sales uplift, POS engagement, and post-campaign sentiment analysis.`;
    setGeneratedPlan(plan);
    setIsGeneratingPlan(false);
  };

  const cardSurface = isLight
    ? 'bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 shadow-xl'
    : 'bg-slate-900/90 border border-white/15 border-b-4 border-b-slate-800 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.7)]';

  const inputSurface = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-slate-950 border-white/15 text-white';

  return (
    <div
      className={`w-full max-w-[1440px] mx-auto rounded-3xl border-2 border-b-4 shadow-2xl p-4 sm:p-8 transition-colors ${
        isLight
          ? 'bg-gradient-to-br from-amber-50/70 via-white to-teal-50/70 border-amber-200 border-b-amber-300 text-slate-900'
          : 'bg-gradient-to-br from-slate-950 via-slate-950 to-slate-900 border-white/15 border-b-slate-800 text-white'
      }`}
    >
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-orange-500 via-amber-500 to-teal-500 border-b-4 border-orange-700 flex items-center justify-center shadow-lg shrink-0">
            <i className="fa-solid fa-bullhorn text-white text-2xl drop-shadow"></i>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-3xl font-black tracking-tight">Goodgift Digital</h1>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                Lagos, Nigeria · Advertising &amp; PR Agency
              </span>
            </div>
            <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Conceptualised &amp; Authored by <strong>Bethel Chukwunyere</strong> (Reg. No: 301901476) · Submitted: 14 November 2026
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'profile', label: 'Agency Profile', icon: 'fa-building' },
            { id: 'departments', label: 'Departments', icon: 'fa-sitemap' },
            { id: 'ethics', label: 'Ethics & ARCON', icon: 'fa-scale-balanced' },
            { id: 'comparison', label: 'Social vs Traditional', icon: 'fa-chart-column' },
            { id: 'case-study', label: 'Share a Coke Case Study', icon: 'fa-bottle-droplet' },
            { id: 'planner', label: 'Campaign Planner', icon: 'fa-wand-magic-sparkles' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-gradient-to-b from-orange-500 to-amber-600 border-b-2 border-orange-800 text-white shadow-md'
                  : isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700'
                  : 'bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300'
              }`}
            >
              <i className={`fa-solid ${tab.icon} text-xs`}></i>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* CONTENT SECTIONS */}
      <div className="mt-6">
        {/* 1. PROFILE TAB */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h2 className="text-lg font-black text-orange-500 flex items-center gap-2.5">
                <i className="fa-solid fa-compass"></i>
                <span>Corporate Concept, Vision &amp; Mission</span>
              </h2>
              <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                <strong>Goodgift Digital</strong> is a premier Lagos-based advertising and public relations agency dedicated to serving small businesses, start-ups, entrepreneurs, and established Nigerian organisations. Our core purpose is to help clients improve brand visibility, communicate effectively with their target audiences, and support commercial growth through innovative creative and digital solutions.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-amber-50/50 border-amber-200' : 'bg-slate-950/60 border-white/10'}`}>
                  <h3 className="text-sm font-black text-amber-400 mb-1 flex items-center gap-2">
                    <i className="fa-solid fa-eye"></i> Our Vision
                  </h3>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    To become a trusted Nigerian digital advertising and PR agency recognised universally for creativity, ethical communication, and measurable commercial results.
                  </p>
                </div>
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-teal-50/50 border-teal-200' : 'bg-slate-950/60 border-white/10'}`}>
                  <h3 className="text-sm font-black text-teal-400 mb-1 flex items-center gap-2">
                    <i className="fa-solid fa-bullseye"></i> Our Mission
                  </h3>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    To help organisations reach the right audiences through strategic communication, engaging content, and appropriate modern technology.
                  </p>
                </div>
              </div>
            </div>

            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h3 className="text-base font-black flex items-center gap-2.5 text-amber-400">
                <i className="fa-solid fa-gem"></i> Core Values
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { title: 'Creativity & Innovation', desc: 'Pushing boundaries with fresh ideas and digital trends.' },
                  { title: 'Professionalism & Accountability', desc: 'Maintaining the highest standards in client delivery.' },
                  { title: 'Honesty & Transparency', desc: 'Clear billing, truthful claims, and open communication.' },
                  { title: 'Respect for Clients & Audiences', desc: 'Valuing consumer trust and cultural nuances.' },
                  { title: 'Ethical Communication', desc: 'Adhering strictly to ARCON and NDPA regulations.' },
                  { title: 'Measurable Performance', desc: 'Focusing on real KPIs, reach, engagement, and ROI.' }
                ].map((val, idx) => (
                  <div key={idx} className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                    <h4 className="text-xs font-black mb-1">{val.title}</h4>
                    <p className={`text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{val.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h3 className="text-base font-black flex items-center gap-2.5 text-teal-400">
                <i className="fa-solid fa-handshake-angle"></i> Comprehensive Agency Services
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h4 className="text-xs font-black text-orange-400 mb-2 uppercase tracking-wide">Advertising &amp; Digital Services</h4>
                  <ul className={`text-xs space-y-1.5 list-disc pl-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    <li>Social Media Management (Facebook, Instagram, TikTok, X, WhatsApp)</li>
                    <li>Digital Advertising Campaigns &amp; Audience Targeting</li>
                    <li>AI-Assisted Video Advert Production &amp; Scriptwriting</li>
                    <li>Campaign Planning &amp; Brand Identity Development</li>
                    <li>Graphic Design &amp; Website Design</li>
                  </ul>
                </div>
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h4 className="text-xs font-black text-teal-400 mb-2 uppercase tracking-wide">Public Relations (PR) Services</h4>
                  <ul className={`text-xs space-y-1.5 list-disc pl-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    <li>Media Relations &amp; Press Release Distribution</li>
                    <li>Event Publicity &amp; Launch Management</li>
                    <li>Reputation &amp; Crisis Management</li>
                    <li>Stakeholder Communication &amp; Community Building</li>
                    <li>Brand Advocacy &amp; Ethical Influencer Partnerships</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. DEPARTMENTS TAB */}
        {activeTab === 'departments' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h2 className="text-lg font-black text-orange-500 flex items-center gap-2.5">
                <i className="fa-solid fa-sitemap"></i>
                <span>Organisational Structure, Management &amp; Operations</span>
              </h2>
              <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                To maintain high accountability, seamless collaboration, and exceptional client delivery, Goodgift Digital is structured into six specialised operational departments.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                {[
                  {
                    title: 'Managing Director',
                    icon: 'fa-user-tie',
                    color: 'text-orange-400',
                    desc: 'Provides overall leadership, approves business strategies and budgets, supervises departments, and maintains key executive client relationships.'
                  },
                  {
                    title: 'Account & Client Service',
                    icon: 'fa-handshake',
                    color: 'text-amber-400',
                    desc: 'Receives client briefs, identifies needs, prepares proposals, communicates campaign progress, and obtains formal approval before publishing.'
                  },
                  {
                    title: 'Creative & Production',
                    icon: 'fa-palette',
                    color: 'text-fuchsia-400',
                    desc: 'Develops advertising concepts, writes compelling promotional messages, designs stunning graphics, and produces high-impact video adverts.'
                  },
                  {
                    title: 'Digital Marketing',
                    icon: 'fa-bullhorn',
                    color: 'text-teal-400',
                    desc: 'Manages social media accounts, develops digital advertising strategies, conducts precise audience targeting, and monitors campaign metrics.'
                  },
                  {
                    title: 'PR & Communications',
                    icon: 'fa-newspaper',
                    color: 'text-cyan-400',
                    desc: 'Handles media relations, press releases, event publicity, reputation management, and stakeholder engagement across Nigeria.'
                  },
                  {
                    title: 'Finance & Administration',
                    icon: 'fa-file-invoice-dollar',
                    color: 'text-emerald-400',
                    desc: 'Manages invoices, financial records, contracts, staff coordination, billing transparency, and internal agency administration.'
                  }
                ].map((dept, idx) => (
                  <div key={idx} className={`p-5 rounded-2xl border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 ${dept.color}`}>
                        <i className={`fa-solid ${dept.icon} text-base`}></i>
                      </div>
                      <h3 className="text-sm font-black">{dept.title}</h3>
                    </div>
                    <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{dept.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. ETHICS TAB */}
        {activeTab === 'ethics' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h2 className="text-lg font-black text-orange-500 flex items-center gap-2.5">
                <i className="fa-solid fa-scale-balanced"></i>
                <span>Ethics &amp; Client Servicing in the Nigerian Environment</span>
              </h2>
              <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Ethics is paramount in advertising and public relations because promotional messages directly shape consumer decisions and public opinions in Nigeria.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className={`p-5 rounded-2xl border space-y-3 ${isLight ? 'bg-amber-50/60 border-amber-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-amber-400 flex items-center gap-2">
                    <i className="fa-solid fa-shield-halved"></i> Regulatory Compliance (ARCON &amp; NDPA)
                  </h3>
                  <ul className={`text-xs space-y-2 list-disc pl-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    <li>Strict adherence to the <strong>Advertising Regulatory Council of Nigeria (ARCON) Act 2022</strong>.</li>
                    <li>Full compliance with the <strong>Nigeria Data Protection Act (NDPA) 2023</strong> for consumer privacy.</li>
                    <li>Ensuring all advertising claims are truthful, scientifically clear, and supported by concrete evidence.</li>
                    <li>Zero tolerance for fake testimonials, misleading product information, or fabricated endorsements.</li>
                  </ul>
                </div>

                <div className={`p-5 rounded-2xl border space-y-3 ${isLight ? 'bg-teal-50/60 border-teal-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-teal-400 flex items-center gap-2">
                    <i className="fa-solid fa-bottle-droplet"></i> Beverage Advertising Standards
                  </h3>
                  <ul className={`text-xs space-y-2 list-disc pl-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    <li>Avoiding irresponsible marketing or targeting of children.</li>
                    <li>Never suggesting that consuming a soft drink guarantees good health, popularity, or success.</li>
                    <li>Properly disclosing all paid influencer partnerships and protecting confidential client data.</li>
                    <li>Promptly investigating public complaints and establishing professional crisis responses.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. COMPARISON TAB */}
        {activeTab === 'comparison' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h2 className="text-lg font-black text-orange-500 flex items-center gap-2.5">
                <i className="fa-solid fa-chart-column"></i>
                <span>Critical Analysis: Social Media vs. Traditional Media</span>
              </h2>
              <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                While social media provides powerful two-way interaction, affordability, and precise targeting (Facebook, Instagram, TikTok, X, WhatsApp), traditional media like Television and Print offer unmatched audiovisual storytelling, emotional connection, and broad physical exposure.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className={`p-5 rounded-2xl border space-y-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-teal-400 flex items-center gap-2">
                    <i className="fa-solid fa-share-nodes"></i> Social Media
                  </h3>
                  <ul className={`text-[11px] space-y-1.5 list-disc pl-4 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <li>Direct two-way consumer communication</li>
                    <li>Specific audience targeting (location, interests)</li>
                    <li>Affordable organic &amp; flexible paid budgets</li>
                    <li>Real-time performance analytics</li>
                    <li>*Weaknesses: Algorithm restrictions, negative viral feedback, data access divides.*</li>
                  </ul>
                </div>

                <div className={`p-5 rounded-2xl border space-y-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-amber-400 flex items-center gap-2">
                    <i className="fa-solid fa-tv"></i> Television Media
                  </h3>
                  <ul className={`text-[11px] space-y-1.5 list-disc pl-4 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <li>Powerful moving images, sound &amp; storytelling</li>
                    <li>Broad mass audience exposure</li>
                    <li>Strong emotional connection with viewers</li>
                    <li>Reaches audiences offline</li>
                    <li>*Weaknesses: High production and airtime costs, limited immediate interaction.*</li>
                  </ul>
                </div>

                <div className={`p-5 rounded-2xl border space-y-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-orange-400 flex items-center gap-2">
                    <i className="fa-solid fa-newspaper"></i> Print Media
                  </h3>
                  <ul className={`text-[11px] space-y-1.5 list-disc pl-4 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <li>Detailed product information in physical formats</li>
                    <li>Longer reader retention &amp; revisits</li>
                    <li>Targeted niche publications</li>
                    <li>*Weaknesses: Lower interactivity, shorter newspaper lifespan, hard to measure direct response.*</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. CASE STUDY TAB */}
        {activeTab === 'case-study' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h2 className="text-lg font-black text-orange-500 flex items-center gap-2.5">
                <i className="fa-solid fa-bottle-droplet"></i>
                <span>Practical Application: Coca-Cola's "Share a Coke" Campaign</span>
              </h2>
              <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Goodgift Digital recommends an <strong>Integrated Advertising Campaign</strong> combining social media, television, and print, modeled after Coca-Cola's legendary <em>Share a Coke</em> campaign.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className={`p-5 rounded-2xl border space-y-2 ${isLight ? 'bg-amber-50/50 border-amber-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-amber-400">The Campaign Concept</h3>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    Personalised packaging featuring popular names on bottles and cans. Consumers were encouraged to find bottles carrying their names or family member names, take photos, and share them online with friends.
                  </p>
                </div>
                <div className={`p-5 rounded-2xl border space-y-2 ${isLight ? 'bg-teal-50/50 border-teal-200' : 'bg-slate-950/70 border-white/10'}`}>
                  <h3 className="text-sm font-black text-teal-400">Goodgift Digital Nigerian Adaptation</h3>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    Localized names across Nigerian cultures, combined with short TikTok/Instagram influencer videos, a national TV commercial celebrating community togetherness, newspaper placements, and retail point-of-sale displays.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6. PLANNER TAB */}
        {activeTab === 'planner' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-3xl space-y-4 ${cardSurface}`}>
              <h2 className="text-lg font-black text-orange-500 flex items-center gap-2.5">
                <i className="fa-solid fa-wand-magic-sparkles"></i>
                <span>Interactive Integrated Campaign Planner</span>
              </h2>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Enter client parameters below to generate a professional Goodgift Digital multi-channel strategy incorporating social media, TV, and print in compliance with ARCON guidelines.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Product / Client</label>
                  <input
                    type="text"
                    value={clientProduct}
                    onChange={e => setClientProduct(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${inputSurface}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Target Audience</label>
                  <input
                    type="text"
                    value={targetAudience}
                    onChange={e => setTargetAudience(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${inputSurface}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Budget Tier</label>
                  <select
                    value={budgetTier}
                    onChange={e => setBudgetTier(e.target.value as any)}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-bold ${inputSurface}`}
                  >
                    <option value="Startup">Startup Budget</option>
                    <option value="Growth">Growth Scale</option>
                    <option value="Enterprise">Enterprise National</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Campaign Goal / Objective</label>
                <input
                  type="text"
                  value={campaignGoal}
                  onChange={e => setCampaignGoal(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs ${inputSurface}`}
                />
              </div>

              <button
                type="button"
                onClick={handleGenerateCampaign}
                disabled={isGeneratingPlan}
                className="min-h-[44px] w-full py-3 rounded-xl bg-gradient-to-b from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 border-b-4 border-orange-800 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <i className={`fa-solid ${isGeneratingPlan ? 'fa-spinner fa-spin' : 'fa-bolt'}`}></i>
                <span>{isGeneratingPlan ? 'Goodgift Digital AI Generating Strategy...' : 'Generate Integrated Campaign Strategy'}</span>
              </button>

              {generatedPlan && (
                <div className={`p-5 rounded-2xl border space-y-3 font-mono text-xs whitespace-pre-wrap ${isLight ? 'bg-slate-50 border-slate-300 text-slate-800' : 'bg-slate-950 border-white/20 text-teal-300'}`}>
                  {generatedPlan}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
