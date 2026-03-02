# StudyLens - AI-Powered Student Learning Analytics

StudyLens is a modern student learning analytics web application built with React, Tailwind CSS, and Google Gemini AI. It helps students visualize their learning progress, identify weak spots, and receive personalized tutoring based on their quiz performance data.

## 🚀 Features

- **Intelligent Dashboard**: Real-time analytics including Momentum Score, Mistake Pattern detection, and a prioritized Focus Queue.
- **Data Visualizations**: 
  - **Weakness Heatmap**: Color-coded bar chart showing average scores per topic.
  - **Score Progression**: Time-series line chart showing performance trends over 3 months.
- **Gap Detection Alerts**: Automatic notifications when a topic hasn't been studied for over 10 days.
- **AI Tutor Chat**: A conversational assistant powered by Gemini 3 Flash that provides data-driven study advice and answers follow-up questions.
- **Demo Mode**: Instantly load sample data to explore the platform's capabilities.
- **CSV Support**: Upload your own quiz data (question, topic, score, date, time_spent).

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Vite
- **Styling**: Tailwind CSS 4
- **Charts**: Recharts
- **AI**: Google Gemini 3 Flash (@google/genai)
- **Icons**: Lucide React
- **Animations**: Motion (Framer Motion)

## 📦 Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd studylens
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   Create a `.env` file in the root directory and add your Gemini API key:
   ```env
   VITE_GEMINI_API_KEY=your_api_key_here
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

## 🧪 Integrated Testbench (Demo Mode)
Instead of requiring manual setup of external files, StudyLens includes a Live Testbench accessible directly via the "Start Demo" button on the landing page.

Instant Hydration: Clicking "Start Demo" injects a comprehensive sample dataset into the application state.

Sample Profile ("Alex"): Includes 3 months of simulated quiz data across multiple subjects (History, Math, Science).

Logic Verification: This mode allows judges and users to immediately verify the Gap Detection algorithms, Momentum Scoring, and AI Tutor responsiveness without manual data entry.

Data Structure: The demo data follows the required schema: question, topic, score, date, time_spent.

## 📄 Documentation

Comprehensive project documentation is available in [DOCUMENTATION.md](DOCUMENTATION.md). This includes methodology, approach, results, and testing procedures.

## ⚖️ License

SPDX-License-Identifier: Apache-2.0
