// The LaTeX preamble of the original CV (comments removed), used by tex.js. The Margin style and
// this preamble are based on the CV template by Theodore P. Pavlic, Copyright (c) 2007, 2008,
// 2009, 2010, 2011 by Theodore P. Pavlic; the .tex says so in its first lines.
// {{fontSize}} and {{paper}} are filled in from the CV style.
export const PREAMBLE = String.raw`% Based on the CV template Copyright (c) 2007, 2008, 2009, 2010, 2011 by Theodore P. Pavlic
\documentclass[{{fontSize}}pt]{article}
\usepackage{changepage,tabularx,multicol}
\def\changemargin#1#2{\list{}{\rightmargin#2\leftmargin#1}\item[]}
\let\endchangemargin=\endlist
\usepackage{calc}

\usepackage{ragged2e}

\makeatletter
\newlength{\bibhang}
\setlength{\bibhang}{1em}
\newlength{\bibsep}
 {\@listi \global\bibsep\itemsep \global\advance\bibsep by\parsep}
\newenvironment{bibsection}%
        {\vspace{-\baselineskip}\begin{list}{}{%
       \setlength{\leftmargin}{\bibhang}%
       \setlength{\itemindent}{-\leftmargin}%
       \setlength{\itemsep}{\bibsep}%
       \setlength{\parsep}{\z@}%
        \setlength{\partopsep}{0pt}%
        \setlength{\topsep}{0pt}}}
        {\end{list}\vspace{-.6\baselineskip}}
\makeatother

\reversemarginpar

\usepackage[paper={{paper}}paper,
            marginparwidth=1.2in,     % Length of section titles
            marginparsep=.05in,       % Space between titles and text
            margin=1in,               % 1 inch margins
            includemp]{geometry}

\setlength{\parindent}{-0.2in}
\setlength{\leftskip}{0.2in}

\usepackage{paralist}

\usepackage{fancyhdr,lastpage}
\pagestyle{fancy}
\fancyhf{}\renewcommand{\headrulewidth}{0pt}
\fancyfootoffset{\marginparsep+\marginparwidth}
\newlength{\footpageshift}
\setlength{\footpageshift}
          {0.5\textwidth+0.5\marginparsep+0.5\marginparwidth-2in}
          \fancyfoot[FR]{\hspace{\footpageshift}%
       \parbox{4.4in}{\, \hfill %
                  {{surname}} {\em CV} (\today),  \arabic{page} of \protect\pageref{LastPage} % +LP
                    \hfill \,}}

\usepackage{xcolor}
\definecolor{darkblue}{rgb}{0.0,0.0,0.3}
\usepackage[colorlinks,allcolors=darkblue]{hyperref}

\newcommand{\makeheading}[2][]%
        {\hspace*{-\marginparsep minus \marginparwidth}%
         \begin{minipage}[t]{\textwidth+\marginparwidth+\marginparsep}%
             {\large \bfseries #2 \hfill #1}\\[-0.15\baselineskip]%
                 \rule{\columnwidth}{1pt}%
         \end{minipage}}

\renewcommand{\section}[2]%
{\pagebreak[3]\vspace{1\baselineskip}%
         \phantomsection\addcontentsline{toc}{section}{#1}%
         \hspace{0in}%
         \marginpar{
         \raggedright \scshape #1}#2}

\newenvironment{outerlist}[1][\enskip\textbullet]%
        {\begin{itemize}[#1]}{\end{itemize}}%

\newenvironment{lonelist}[1][\enskip\textbullet]%
        {\vspace{-\baselineskip}\begin{list}{#1}{%
        \setlength{\partopsep}{0pt}%
        \setlength{\topsep}{0pt}}}
        {\end{list}\vspace{-.6\baselineskip}}

\newenvironment{innerlist}[1][\enskip\textbullet]%
        {\begin{compactitem}[#1]}{\end{compactitem}\vspace{6pt}}

\newcommand{\dateitem}[2]{\begin{tabularx}{\textwidth}{@{}p{42pt} X}
#1 & #2 \end{tabularx}

}

\newcommand{\job}[2]{\begin{tabularx}{\textwidth}{@{\hspace{0.2in}}p{60pt} X}
#1 & #2 \end{tabularx}

}

 \newcommand{\talk}[3]{
\ifvmode\vspace{-.8\baselineskip}\fi % (after a margin heading, still in its paragraph: none)
\begin{tabularx}{\textwidth+6pt}{@{\hspace{0in}} l X}
\texttt{#1} \hspace{0pt} & #2 \\
& \vspace{-.6\baselineskip} \begin{innerlist}\item[] #3\end{innerlist}
 \end{tabularx}
}

 \newenvironment{talks}{\ifvmode\vspace{.2\baselineskip}\fi}{\vspace{-1\baselineskip}}

\newenvironment{loneinnerlist}[1][\enskip\textbullet]%
        {\vspace{-\baselineskip}\begin{compactitem}[#1]}
        {\end{compactitem}\vspace{-.6\baselineskip}}

\newcommand{\blankline}{\quad\pagebreak[3]}
\newcommand{\halfblankline}{\quad\vspace{-0.5\baselineskip}\pagebreak[3]}

\newcommand\doilink[1]{\href{http://dx.doi.org/#1}{#1}}
\newcommand\doi[1]{doi:\doilink{#1}}

\providecommand*\url[1]{\href{#1}{#1}}
\renewcommand*\url[1]{\href{#1}{\texttt{#1}}}

\providecommand*\email[1]{\href{mailto:#1}{#1}}

\providecommand\BibTeX{{B\kern-.05em{\sc i\kern-.025em b}\kern-.08em
    \TeX}}
\providecommand\Matlab{\textsc{Matlab}}

\usepackage{datetime2}
`;
