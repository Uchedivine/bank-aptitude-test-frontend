'use client'; 

import { useState, useEffect } from 'react';

// ==========================================
// 1. INTERFACES
// ==========================================
interface Category {
  id: number;
  name: string;
}

interface Question {
  id: number;
  question_text: string;
  options: string[]; 
  category: Category;
  correct_option_index: number; 
  explanation: string; 
  year: number;
}

export default function Home() {
  // ==========================================
  // 2. STATE
  // ==========================================
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAnswers, setSelectedAnswers] = useState<{[key: number]: number}>({});
  
  const [timeLeft, setTimeLeft] = useState(0); 
  const [isTimeUp, setIsTimeUp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [timerStarted, setTimerStarted] = useState(false); // NEW: Track if timer has started
  const [timerPaused, setTimerPaused] = useState(false); // NEW: Track if timer is paused

  // DARK MODE STATE
  const [darkMode, setDarkMode] = useState(false);

  // NEW: YEAR FILTER STATE
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>('all');

  const score = questions.filter(q => selectedAnswers[q.id] === q.correct_option_index).length;

  // ==========================================
  // 3. LOGIC
  // ==========================================
  
  // A. FETCH FUNCTION (Robust Version)
  const fetchQuestions = (year: string = 'all') => {
    setLoading(true);
    
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001';
    const url = year === 'all' 
      ? `${apiUrl}/api/questions` 
      : `${apiUrl}/api/questions?year=${year}`;

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error('Network response was not ok');
        return res.json();
      })
      .then((data) => {
        if (!data.data) throw new Error('Invalid data format');

        setQuestions(data.data);
        setAvailableYears(data.years || []); 
        
        setTimeLeft(data.data.length * 45); 
        
        setSelectedAnswers({});
        setIsTimeUp(false);
        setHasSubmitted(false);
        setTimerStarted(false); // NEW: Reset timer started state
        setTimerPaused(false); // NEW: Reset timer paused state
        setLoading(false);
      })
      .catch((error) => {
        console.error('Error fetching questions:', error);
        alert("Failed to load questions. Please check if your Laravel backend is running.");
        setLoading(false);
      });
  };

  // B. INITIAL LOAD
  useEffect(() => {
    // 1. Load Theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      setDarkMode(true);
      document.documentElement.classList.add('dark');
    }

    // 2. Load Quiz Data OR Fetch
    const savedState = localStorage.getItem('quizState');
    if (savedState) {
      const parsed = JSON.parse(savedState);
      if (!parsed.hasSubmitted && parsed.timeLeft > 0) {
        setQuestions(parsed.questions);
        setSelectedAnswers(parsed.selectedAnswers);
        setTimeLeft(parsed.timeLeft);
        setAvailableYears(parsed.availableYears || []); 
        setSelectedYear(parsed.selectedYear || 'all');
        setTimerStarted(parsed.timerStarted || false); // NEW: Restore timer state
        setTimerPaused(parsed.timerPaused || false); // NEW: Restore paused state
        setLoading(false);
        return; 
      }
    }

    // Initial Fetch
    fetchQuestions('all');
  }, []); 

  // C. HANDLE YEAR CHANGE
  const handleYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newYear = e.target.value;
    setSelectedYear(newYear);
    localStorage.removeItem('quizState');
    fetchQuestions(newYear);
  };

  // D. THEME TOGGLE
  const toggleTheme = () => {
    if (darkMode) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      setDarkMode(false);
    } else {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      setDarkMode(true);
    }
  };

  // E. AUTO-SAVE (Updated to save timer started state)
  useEffect(() => {
    if (loading || questions.length === 0) return;
    const stateToSave = { 
      questions, 
      selectedAnswers, 
      timeLeft, 
      hasSubmitted,
      availableYears,
      selectedYear,
      timerStarted, // NEW: Save timer state
      timerPaused // NEW: Save paused state
    };
    localStorage.setItem('quizState', JSON.stringify(stateToSave));
  }, [questions, selectedAnswers, timeLeft, hasSubmitted, loading, availableYears, selectedYear, timerStarted, timerPaused]);

  // F. SUBMIT
  const submitQuiz = async () => {
    if (hasSubmitted || isSubmitting) return;
    setIsSubmitting(true);
    setIsTimeUp(true); 

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8001';
      const response = await fetch(`${apiUrl}/api/submit-score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ score, total_questions: questions.length, answers: selectedAnswers }),
      });
      if (response.ok) {
        setHasSubmitted(true);
        localStorage.removeItem('quizState'); 
      }
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // G. TIMER (Modified to only run when started and not paused)
  useEffect(() => {
    if (loading || isTimeUp || hasSubmitted || !timerStarted || timerPaused) return; // NEW: Check if timer paused
    if (timeLeft === 0) { submitQuiz(); return; }
    const timerId = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(timerId);
  }, [timeLeft, loading, isTimeUp, hasSubmitted, timerStarted, timerPaused]); // NEW: Added timerPaused dependency

  // H. HELPERS
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60; 
    return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleOptionClick = (questionId: number, index: number) => {
    if (isTimeUp || hasSubmitted) return;
    setSelectedAnswers(prev => ({ ...prev, [questionId]: index }));
  };

  const handleRetake = () => {
    localStorage.removeItem('quizState'); 
    window.location.reload(); 
  };

  const getFeedbackMessage = () => {
    const percentage = (score / questions.length) * 100;
    if (percentage >= 80) return "Excellent Work! 🌟";
    if (percentage >= 50) return "Good Job! Keep practicing. 👍";
    return "Don't give up! Try again. 💪";
  };

  // NEW: Start timer function
  const startTimer = () => {
    setTimerStarted(true);
    setTimerPaused(false);
  };

  // NEW: Toggle pause/resume timer
  const togglePauseTimer = () => {
    setTimerPaused(!timerPaused);
  };

  if (loading) {
    return <div className="flex justify-center items-center h-screen text-2xl font-bold text-blue-600 dark:text-blue-400 dark:bg-black">Loading...</div>;
  }

  // ==========================================
  // 4. RENDER
  // ==========================================
  return (
    <main className="min-h-screen bg-gray-100 dark:bg-black pb-20 transition-colors duration-300">
      
      {/* STICKY HEADER */}
      <div className="sticky top-0 z-50 shadow-md">
        <div className="bg-white dark:bg-neutral-900 border-b border-gray-200 dark:border-neutral-800 px-6 py-4 flex justify-between items-center transition-colors duration-300">
          <div>
             <h1 className="text-xl font-bold text-gray-800 dark:text-white">Bank Aptitude Test</h1>
             <p className="text-xs text-gray-500 dark:text-gray-400">Practice Mode</p>
          </div>
          
          <div className="flex items-center gap-4">
             <button 
               onClick={toggleTheme}
               className="p-2 rounded-full bg-gray-200 dark:bg-neutral-700 text-gray-800 dark:text-yellow-300 hover:bg-gray-300 dark:hover:bg-neutral-600 transition"
             >
               {darkMode ? '☀️' : '🌙'}
             </button>

             {!hasSubmitted && (
                <div className="flex items-center gap-3">
                  {/* NEW: Start/Pause Timer Buttons */}
                  {!timerStarted ? (
                    <button
                      onClick={startTimer}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-2 px-4 rounded-lg transition"
                    >
                      Start Timer
                    </button>
                  ) : (
                    <button
                      onClick={togglePauseTimer}
                      className={`${
                        timerPaused 
                          ? 'bg-green-600 hover:bg-green-700' 
                          : 'bg-orange-600 hover:bg-orange-700'
                      } text-white text-sm font-bold py-2 px-4 rounded-lg transition`}
                    >
                      {timerPaused ? '▶ Resume' : '⏸ Pause'}
                    </button>
                  )}
                  {/* Timer Display */}
                  <div className={`text-2xl font-mono font-bold ${
                    !timerStarted ? 'text-gray-400 dark:text-gray-500' : 
                    timerPaused ? 'text-orange-600 dark:text-orange-400' :
                    timeLeft < 60 ? 'text-red-600 animate-pulse' : 
                    'text-blue-600 dark:text-blue-400'
                  }`}>
                    {isTimeUp ? "TIME UP!" : formatTime(timeLeft)}
                  </div>
                </div>
             )}
          </div>
        </div>

        {!hasSubmitted && (
          <div className="bg-blue-50 dark:bg-neutral-800 border-b border-blue-200 dark:border-neutral-700 px-6 py-3 transition-colors duration-300">
             <div className="max-w-3xl mx-auto flex justify-between items-center">
                 <span className="text-blue-800 dark:text-blue-200 font-semibold">Questions Answered: {Object.keys(selectedAnswers).length} / {questions.length}</span>
                 <span className="text-2xl font-bold text-blue-900 dark:text-white">Score: {score}</span>
             </div>
          </div>
        )}
      </div>

      <div className="max-w-3xl mx-auto px-5 mt-8">
        
        {/* NEW: YEAR SELECTOR (Only show if not submitted) */}
        {!hasSubmitted && (
          <div className="mb-6 flex justify-end">
             <select 
               value={selectedYear}
               onChange={handleYearChange}
               className="bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-600 text-gray-700 dark:text-gray-200 py-2 px-4 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
             >
               <option value="all">All Years</option>
               {availableYears.map((year) => (
                 <option key={year} value={year}>{year}</option>
               ))}
             </select>
          </div>
        )}

        {hasSubmitted ? (
          /* RESULT VIEW */
          <div className="bg-white dark:bg-neutral-900 rounded-xl shadow-lg p-8 text-center animate-fade-in-up transition-colors duration-300">
            <div className="mb-6">
              <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 text-4xl font-bold mb-4">
                {Math.round((score / questions.length) * 100)}%
              </div>
              <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">Test Completed!</h2>
              <p className="text-gray-600 dark:text-gray-300 text-lg">{getFeedbackMessage()}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 mb-8 max-w-md mx-auto">
              <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg border border-green-200 dark:border-green-800">
                <p className="text-green-800 dark:text-green-400 text-sm font-semibold">Correct Answers</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-500">{score}</p>
              </div>
              <div className="bg-gray-50 dark:bg-neutral-800 p-4 rounded-lg border border-gray-200 dark:border-neutral-700">
                <p className="text-gray-800 dark:text-gray-300 text-sm font-semibold">Total Questions</p>
                <p className="text-3xl font-bold text-gray-600 dark:text-gray-200">{questions.length}</p>
              </div>
            </div>
            <button onClick={handleRetake} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-full shadow transition transform hover:scale-105">
              Retake Test
            </button>
          </div>

        ) : (
          /* QUIZ VIEW */
          <>
            <div className="space-y-6">
              {questions.map((q, index) => {
                const userAnswerIndex = selectedAnswers[q.id];
                const isAnswered = userAnswerIndex !== undefined;

                return (
                  <div key={q.id} className={`bg-white dark:bg-neutral-900 rounded-lg shadow-md overflow-hidden transition-colors duration-300 ${isTimeUp && !isAnswered ? 'opacity-60 grayscale' : ''}`}>
                    <div className="bg-blue-600 dark:bg-blue-900 p-4">
                      <div className="flex justify-between items-start">
                        <span className="text-blue-200 text-xs font-bold uppercase">{q.category.name}</span>
                        <span className="bg-blue-700 text-blue-100 text-[10px] px-2 py-1 rounded-full">{q.year}</span>
                      </div>
                      <h2 className="text-white text-lg font-semibold mt-1">{index + 1}. {q.question_text}</h2>
                    </div>

                    <div className="p-4 grid grid-cols-1 gap-3">
                      {q.options.map((option, optIndex) => {
                         let buttonClass = "text-left p-3 border rounded transition ";
                         if (!isAnswered) {
                           buttonClass += "border-gray-200 dark:border-neutral-700 text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-neutral-800 hover:border-blue-300";
                         } else {
                           if (q.correct_option_index === optIndex) {
                               buttonClass += "bg-green-100 dark:bg-green-900/40 border-green-500 text-green-900 dark:text-green-300 font-bold";
                           } else if (userAnswerIndex === optIndex) {
                               buttonClass += "bg-red-100 dark:bg-red-900/40 border-red-500 text-red-900 dark:text-red-300";
                           } else {
                               buttonClass += "border-gray-200 dark:border-neutral-700 text-gray-400 dark:text-neutral-500 opacity-50";
                           }
                         }

                        return (
                          <button 
                            key={optIndex}
                            onClick={() => handleOptionClick(q.id, optIndex)}
                            disabled={isTimeUp || hasSubmitted} 
                            className={buttonClass}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                    {(isAnswered || isTimeUp) && (
                       <div className="bg-gray-50 dark:bg-neutral-800 p-4 text-sm text-gray-600 dark:text-gray-300 border-t dark:border-neutral-700">
                          <span className="font-bold">Explanation: </span> 
                          {q.explanation ? q.explanation : `The correct answer is Option ${['A','B','C','D'][q.correct_option_index]}.`}
                       </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!isTimeUp && (
              <div className="mt-8 mb-12 flex justify-center">
                <button
                  onClick={submitQuiz}
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-full shadow-lg transition transform hover:scale-105"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Test'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}