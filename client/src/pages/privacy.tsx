import { Shield, Eye, Lock, Database, Activity } from "lucide-react";
import { Link } from "wouter";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { SEO } from "@/components/SEO";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-light-grey">
      <SEO title="Privacy Policy | RunAnalytics" description="How RunAnalytics collects, uses, stores and deletes account, Strava and AI Coach data." url="https://aitracker.run/privacy" />
      <PublicHeader />

      <main className="max-w-4xl mx-auto px-6 py-12">
        <h1 className="text-4xl font-bold text-charcoal mb-8">RunAnalytics Privacy Policy</h1>
        <div className="prose prose-lg max-w-none">
          <div className="mb-8">
            <p className="text-gray-600 text-lg">
              <strong>Last Updated:</strong> November 7, 2026
            </p>
            <p className="text-gray-600">
              At RunAnalytics, we are committed to protecting your privacy and ensuring the security of your personal information. 
              This Privacy Policy explains how we collect, use, and safeguard your data when you use our AI-powered running analytics platform.
            </p>
          </div>

          <aside className="mb-8 rounded-lg border border-orange-200 bg-orange-50 p-6">
            <h2 className="text-xl font-semibold">Using the iPhone or iPad app?</h2>
            <p className="mt-2">This policy also applies to your app account. Our app-specific notice explains AI and voice processing, Strava data, notifications, Apple purchases and account controls.</p>
            <Link href="/ios-app/privacy" className="mt-4 inline-flex rounded-lg bg-[#bd3c08] px-5 py-3 font-semibold text-white">Read the app privacy notice</Link>
          </aside>
          <div className="grid gap-8">
            <section id="phone-recordings" className="bg-white rounded-lg p-6 border border-gray-200">
              <h2 className="text-xl font-semibold text-charcoal mb-4">Phone run recording and Apple Health</h2>
              <div className="space-y-3 text-gray-700">
                <p>The native app can record runs without a connected service or coaching subscription. Starting a run requests precise location permission. Location updates continue during active recording in the background or with the screen locked, and stop when paused, finished, discarded or signed out. An interrupted recording can recover at its last saved checkpoint; force-quitting stops recording.</p>
                <p>GPS routes, individual Bluetooth heart-rate samples and drafts remain in protected, account-scoped files on the recording device. Run names, dates, distance, running and elapsed time, and optional effort, notes, splits, laps and average heart rate sync privately to your account on Cloudflare. Raw GPS coordinates and individual heart-rate samples are excluded from that upload. Phone summaries are not forwarded to the AI coach, messaging services, Garmin or Strava.</p>
                <p>Bluetooth sensors require permission and your selection. Route maps use Apple map services. If you choose Save to Apple Health, separate system permissions control saving the workout and heart rate; GPS route export also requires your explicit choice. Apple Health manages exported copies according to your device and Apple settings. Live Activities can display run statistics on your Lock Screen; audio announcements are optional.</p>
                <p>Signing out pauses recording and retains that account’s local files. Account deletion from the app removes its local recording files and server summaries. Removing the app removes its local recordings but does not delete your account. Copies already exported to Apple Health remain there and can be managed in Apple Health.</p>
              </div>
            </section>
            <section id="garmin" className="bg-white rounded-lg p-6 border border-gray-200">
              <h2 className="text-xl font-semibold text-charcoal mb-4">Garmin Connect activity sync</h2>
              <div className="space-y-3 text-gray-700">
                <p>You can separately review and send training workouts and courses to your linked Garmin Connect account. A send shares the selected workout name, instructions, steps, targets and calendar date, or the course name, description, route coordinates and elevation. GPX files are parsed in your browser; course previews are validated on Cloudflare. We keep a metadata-only send log with content hashes, Garmin account hash, remote item IDs, date and delivery state to prevent duplicates and recover partial sends. We do not store GPX files or course geometry in this log. The log remains when Garmin is disconnected and is removed when you delete your RunAnalytics account. Sent copies remain in Garmin Connect, where you can manage them. Sending is manual and does not automatically update later plan changes or confirm delivery to a watch.</p>
                <p>You can use Connect with Garmin to sign in or create a RunAnalytics account, or link Garmin to an account you already use. We use the Garmin user ID verified through Garmin authorization to identify the linked account. Garmin does not provide an email address in this flow; you can add one in Settings. We do not merge accounts based on an unverified email or name.</p>
                <p>After you expressly consent and authorize RunAnalytics in Garmin Connect, we receive new running activity summaries. These may include activity names, dates, distance, duration, speed, elevation, cadence, calories, device information and heart rate where available. Starter access does not import historical Garmin data. Health and sleep sharing requires a separate opt-in.</p>
                <p>Cloudflare hosts the application, stores the private Garmin feed and encrypted connection credentials, and processes delivery notifications for RunAnalytics. We associate imported activities with your own account. We do not sell or license your Garmin data, publish it to other runners, or forward it to Strava.</p>
                <p>Detailed runs have an additional opt-in in Settings or a Garmin run page. With your permission we store GPS coordinates, recorded laps, heart rate, cadence, elevation, power and available FIT running metrics for your private run details. The route preview is rendered inside RunAnalytics without sending coordinates to a map provider. Detailed activity records remain until you delete the run, stop detailed run sync, disconnect Garmin or delete your account. One-use FIT download URLs and temporary file contents are encrypted and expire within 24 hours; temporary file contents are deleted after processing.</p>
                <p><strong>AI transparency:</strong> In this initial direct-sync release, Garmin data and derived information stay outside AI coaching, model prompts, AI training, evaluation and model improvement. We do not send this feed to OpenAI, other AI providers, WhatsApp, Twilio, Meta, Telegram, or email coaching. A future AI feature would require a separate notice and explicit consent, with a way to withdraw it before any such processing starts. The general AI and service-improvement descriptions elsewhere in this policy do not override these Garmin restrictions.</p>
                <p>Your dashboard and Activities list combine Garmin summaries with eligible Strava runs for basic totals, trends and browsing. We compare start time, distance and reported duration to display clear, unambiguous cross-service matches once, keeping each stored source copy separate. Uncertain overlaps remain separate. Combined display data does not enter AI, Runner Score, messaging, or the Strava service. Deletion controls identify the source copy being removed; another connected copy may remain visible.</p>
                <p>If enabled for your connection, you can choose a weekly or monthly Garmin recap. Only the totals you select and the Garmin source (including device model when available) appear on the image. Nothing is posted automatically.</p>
                <p>You can view and export imported Garmin runs in Settings, delete an imported run, or disconnect Garmin to stop collection and delete the imported feed. Transient delivery records expire within seven days. Correct original activity details in Garmin Connect; contact hello@aitracker.run for access, correction or export assistance, including exports larger than the self-service limit. Account deletion also removes the stored Garmin connection and feed. Deleting the imported copy does not delete your original activities from Garmin Connect.</p>
                <p>You can also withdraw Garmin activity-sharing permission in Garmin Connect. RunAnalytics responds to Garmin permission and disconnection notifications. If Garmin is temporarily unavailable during disconnection, local sync stops immediately and remote disconnection is retried.</p>
              </div>
            </section>
            <section id="garmin-health" className="bg-white rounded-lg p-6 border border-gray-200">
              <h2 className="text-xl font-semibold text-charcoal mb-4">Garmin health, sleep and recovery</h2>
              <div className="space-y-3 text-gray-700">
                <p>Health and sleep sync is optional and has a separate consent control on the Recovery page. Authorizing Garmin activity sync alone does not enable it. After you agree and Garmin grants health-sharing permission, we receive new daily, sleep, overnight HRV and stress summaries. Depending on your device, these include resting heart rate, steps, active calories, sleep duration, stages, naps, sleep score and validation status, overnight HRV averages, stress averages and Body Battery. Detailed sensor readings require the additional choices described below; unrequested fields are discarded.</p>
                <p>You can separately enable detailed sleep and recovery readings: sleep-stage times, overnight HRV, sleep oxygen, respiration and breathing variations, all-day heart rate, stress and Body Battery series. Another separate choice enables additional Garmin health readings, including respiration, pulse oxygen, skin temperature deviation, Health Snapshot, VO₂ max, fitness age, hydration, nutrition, body composition, blood pressure, daily movement intervals and solar intensity where available. These details stay private on Cloudflare for up to 90 days. They do not provide medical interpretation or training clearance, and movement intervals do not add duplicate runs to activity totals.</p>
                <p>Cloudflare hosts and stores your private summaries for up to 90 days. We calculate calendar-date trends and personal median baselines for your recovery dashboard. These are wearable estimates, not medical assessments or a validated readiness score. Garmin may update tentative sleep and other summaries after later syncs. Starter access does not provide historical API imports. At your explicit request, we can separately import selected historical sleep and HRV summaries from your own Garmin Connect account or exports. These records are labeled as imported history and use the same privacy, retention, export and deletion controls. Missing nights are left blank, and current synced readings take precedence over imported copies.</p>
                <p><strong>AI transparency:</strong> Health and sleep summaries, recovery trends and baselines are not sent to AI services, AI coaching, Strava, messaging services or email coaching, and are not used to train, evaluate or improve AI models. The Garmin restrictions above apply to this data and derived information as well. We do not sell, license or publish it to other runners.</p>
                <p>You can export up to 2,000 retained summaries on the Recovery page. Detailed exports include retained wellness readings and up to 100 recent detailed runs; individual run pages export that run's complete stored detail. Contact hello@aitracker.run if you need a larger export or correction assistance. Each detailed-data category can be stopped and deleted separately. Stopping health sync deletes its summaries, detailed health records and pending health notifications, without stopping activity sync. Disconnecting Garmin or deleting your RunAnalytics account also deletes the health data. Revoking Garmin health-sharing permission stops collection and deletes the imported health data when RunAnalytics receives that notification. These controls do not delete your originals in Garmin Connect. Transient delivery receipts are cleared after processing and expire within seven days.</p>
              </div>
            </section>
            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <div className="flex items-center space-x-3 mb-4">
                <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Database className="h-4 w-4 text-blue-600" />
                </div>
                <h2 className="text-xl font-semibold text-charcoal">Information We Collect</h2>
              </div>
              
              <div className="space-y-4 text-gray-700">
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Account Information</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Email address and name for account creation</li>
                    <li>Password (encrypted and securely stored)</li>
                    <li>Profile preferences and settings</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Strava Data (Third-Party Integration)</h3>
                  <p className="mb-2 text-sm text-gray-600">
                    When you choose to connect your Strava account, we collect the following data through Strava's official API:
                  </p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Running activities (distance, pace, duration, elevation)</li>
                    <li>Heart rate data (when available)</li>
                    <li>GPS tracking data and routes</li>
                    <li>Basic athlete profile information</li>
                    <li>Activity metadata (timestamps, activity type, descriptions)</li>
                  </ul>
                  <p className="mt-3 text-sm text-gray-600">
                    <strong>Important:</strong> Connecting to Strava is entirely optional. You can use RunAnalytics without a Strava connection, 
                    though some advanced analytics features require activity data.
                  </p>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Usage Data</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li>App usage patterns and feature interactions</li>
                    <li>Performance analytics requests and results</li>
                    <li>Training plan preferences and feedback</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-charcoal mb-2">AI Running Coach Conversations</h3>
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 mt-2">
                    <p className="text-sm font-medium text-purple-900 mb-1">AI Chatbot Data Collection</p>
                    <p className="text-sm text-purple-800 mb-3">
                      When you use our AI Running Coach feature, all conversations are recorded and stored to provide 
                      personalized responses and improve our service quality.
                    </p>
                    <p className="text-sm font-semibold text-purple-900 mb-2">What We Collect:</p>
                    <ul className="list-disc list-inside space-y-1 text-sm text-purple-800 ml-2">
                      <li>Complete conversation history (your questions and AI responses)</li>
                      <li>Conversation timestamps and duration</li>
                      <li>AI-generated insights and recommendations provided to you</li>
                      <li>Chat interaction patterns and feature usage</li>
                    </ul>
                    <p className="text-sm font-semibold text-purple-900 mb-2 mt-3">How We Use This Data:</p>
                    <ul className="list-disc list-inside space-y-1 text-sm text-purple-800 ml-2">
                      <li>Generate personalized running insights based on your fitness data</li>
                      <li>Improve AI accuracy and response quality over time</li>
                      <li>Process relevant running context and messages with AI service providers to generate coaching responses</li>
                      <li>Monitor service quality and identify areas for improvement</li>
                      <li>Provide customer support when you request assistance</li>
                    </ul>
                    <p className="text-sm font-semibold text-purple-900 mb-2 mt-3">Your Control:</p>
                    <ul className="list-disc list-inside space-y-1 text-sm text-purple-800 ml-2">
                      <li>You can view your complete conversation history at any time</li>
                      <li>You can delete individual conversations or your entire chat history</li>
                      <li>Deleted conversations are permanently removed within 30 days</li>
                      <li>AI service providers process relevant conversation content to deliver responses; see the app notice for native chat and voice details</li>
                    </ul>
                    <p className="text-sm text-purple-700 mt-3">
                      <strong>Important:</strong> By using the AI Running Coach, you consent to the collection and use of 
                      your conversation data as described above. If you have concerns about data collection, you can 
                      choose not to use the AI Coach feature while still accessing all other RunAnalytics features.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <div className="flex items-center space-x-3 mb-4">
                <div className="w-8 h-8 bg-strava-orange/10 rounded-lg flex items-center justify-center">
                  <Activity className="h-4 w-4 text-strava-orange" />
                </div>
                <h2 className="text-xl font-semibold text-charcoal">Strava Integration & Data Handling</h2>
              </div>
              
              <div className="space-y-4 text-gray-700">
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <p className="text-sm font-medium text-amber-800 mb-1">Third-Party Integration Notice</p>
                  <p className="text-sm text-amber-700">
                    RunAnalytics integrates with Strava's API to enhance your running analytics. 
                    This integration is governed by both our Privacy Policy and Strava's API Agreement.
                  </p>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">How Strava Data Is Used</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li><strong>Personal Analytics Only:</strong> Your Strava data is used exclusively for your personal running analytics and AI insights</li>
                    <li><strong>No Data Sales:</strong> We never sell, license, or monetize your Strava data in any way</li>
                    <li><strong>Privacy Protection:</strong> Only you can see your own Strava data - we never display other users' data, even if it's public on Strava</li>
                    <li><strong>Enhanced Features:</strong> Strava data enables advanced AI coaching, race predictions, and performance trends</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Your Strava Data Rights</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li><strong>Complete Control:</strong> You can disconnect your Strava account at any time from your settings</li>
                    <li><strong>Data Deletion:</strong> When you disconnect Strava, we delete all your Strava data within 30 days</li>
                    <li><strong>Access Rights:</strong> You can request a copy of all Strava data we have stored for you</li>
                    <li><strong>Strava Access:</strong> You retain full access to your original data on Strava's platform</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Security Measures for Strava Data</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li><strong>Encrypted Storage:</strong> All Strava data is encrypted both in transit (HTTPS) and at rest</li>
                    <li><strong>Secure Authentication:</strong> We use Strava's official OAuth flow for secure authorization</li>
                    <li><strong>Access Controls:</strong> Strict access controls ensure only authorized systems can process your data</li>
                    <li><strong>Breach Notification:</strong> Any security incidents involving your data will be reported to both you and Strava within 24 hours</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Compliance & Third-Party Terms</h3>
                  <p className="mb-2">Our use of Strava data is governed by:</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Strava's API Agreement and Terms of Service</li>
                    <li>Our commitment to data privacy and user rights</li>
                    <li>All applicable data protection laws (GDPR, CCPA, etc.)</li>
                    <li>Industry-standard security practices for third-party integrations</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <div className="flex items-center space-x-3 mb-4">
                <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                  <Eye className="h-4 w-4 text-green-600" />
                </div>
                <h2 className="text-xl font-semibold text-charcoal">How We Use Your Information</h2>
              </div>
              
              <div className="space-y-4 text-gray-700">
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Core Features</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Generate AI-powered performance insights and recommendations</li>
                    <li>Create personalized training plans and race predictions</li>
                    <li>Analyze running efficiency and injury risk factors</li>
                    <li>Calculate VO2 Max and other performance metrics</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Service Improvement</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Improve our AI algorithms and recommendation accuracy</li>
                    <li>Develop new features and analytics capabilities</li>
                    <li>Measure how runners find us. For eligible search visits, we keep the landing page and approved campaign label in this tab for up to 24 hours. If you sign up, we link this to your account and paid conversion for up to 90 days. We respect Do Not Track and Global Privacy Control for this measurement.</li>
                    <li>Ensure platform security and prevent misuse</li>
                    <li>Provide customer support and technical assistance</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <div className="flex items-center space-x-3 mb-4">
                <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                  <Shield className="h-4 w-4 text-purple-600" />
                </div>
                <h2 className="text-xl font-semibold text-charcoal">Data Security</h2>
              </div>
              
              <div className="space-y-4 text-gray-700">
                <p>
                  We implement industry-standard security measures to protect your personal information:
                </p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Encryption of data in transit and at rest</li>
                  <li>Secure authentication and authorization protocols</li>
                  <li>Regular security audits and monitoring</li>
                  <li>Limited access to personal data on a need-to-know basis</li>
                  <li>Secure cloud infrastructure with reputable providers</li>
                </ul>
              </div>
            </section>

            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <div className="flex items-center space-x-3 mb-4">
                <div className="w-8 h-8 bg-orange-100 rounded-lg flex items-center justify-center">
                  <Lock className="h-4 w-4 text-orange-600" />
                </div>
                <h2 className="text-xl font-semibold text-charcoal">Data Sharing and Third Parties</h2>
              </div>
              
              <div className="space-y-4 text-gray-700">
                <p className="font-semibold text-charcoal">
                  We do not sell, rent, or trade your personal information to third parties.
                </p>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Limited Sharing</h3>
                  <p>We may share aggregated, anonymized data for:</p>
                  <ul className="list-disc list-inside space-y-1 mt-2">
                    <li>Research and development of running analytics</li>
                    <li>Industry insights and benchmarking studies</li>
                    <li>Academic research partnerships (with proper anonymization)</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Service Providers</h3>
                  <p>We work with trusted partners for:</p>
                  <ul className="list-disc list-inside space-y-1 mt-2">
                    <li>Cloud hosting and data storage</li>
                    <li>AI processing and analytics</li>
                    <li>Customer support tools</li>
                    <li>Payment processing (if applicable)</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <h2 className="text-xl font-semibold text-charcoal mb-4">Your Rights and Choices</h2>
              
              <div className="space-y-4 text-gray-700">
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Account Control</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Access and update your account information at any time</li>
                    <li>Control data sharing preferences and privacy settings</li>
                    <li>Disconnect Strava integration when desired</li>
                    <li>Delete your account and associated data</li>
                  </ul>
                </div>
                
                <div>
                  <h3 className="font-semibold text-charcoal mb-2">Data Requests</h3>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Request a copy of your personal data</li>
                    <li>Request correction of inaccurate information</li>
                    <li>Request deletion of your data (subject to legal requirements)</li>
                    <li>Object to certain data processing activities</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-lg p-6 border border-gray-200">
              <h2 className="text-xl font-semibold text-charcoal mb-4">Contact Information</h2>
              
              <div className="space-y-4 text-gray-700">
                <p>
                  If you have questions about this Privacy Policy or our data practices, please contact us:
                </p>
                <div className="bg-gray-50 rounded-lg p-4">
                  <ul className="space-y-2">
                    <li><strong>Email:</strong> hello@aitracker.run</li>
                    <li><strong>Address:</strong> RunAnalytics Privacy Team</li>
                    <li><strong>Response Time:</strong> We aim to respond within 5 business days</li>
                  </ul>
                </div>
                
                <p className="text-sm">
                  This Privacy Policy may be updated periodically to reflect changes in our practices or legal requirements. 
                  We will notify users of significant changes via email or through the platform.
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
