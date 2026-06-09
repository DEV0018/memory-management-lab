# Memory Management Laboratory (MemLab)

An interactive web-based simulator for visualizing Operating System memory management concepts, including **Page Replacement (Paging)** and **Memory Allocation (Segmentation)** algorithms.

## ✨ Features

### 📄 Page Replacement Laboratory

* Real-time memory frame visualization.
* Step-by-step execution with playback controls.
* Detailed page fault and eviction explanations.
* Internal state inspection for each algorithm.

#### Supported Algorithms

* **FIFO (First-In, First-Out)**
* **LRU (Least Recently Used)**
* **Optimal (OPT)**

### 🧩 Segmentation & Memory Allocation Laboratory

* Dynamic segment allocation and deallocation.
* Physical memory bar visualization.
* External fragmentation diagnostics.
* Memory compaction support.

#### Supported Allocation Policies

* **First-Fit**
* **Best-Fit**
* **Worst-Fit**

### 📊 Benchmarking Suite

* Compare FIFO, LRU, and Optimal algorithms side by side.
* Animated SVG charts for performance analysis.
* Diagnostic insights and performance rankings.

---

## 🛠️ Tech Stack

* **HTML5**
* **CSS3**
* **Vanilla JavaScript (ES6+)**
* **SVG-based custom charts**

---

## 🚀 Getting Started

### Method 1: Direct File Access

1. Download or clone the repository.
2. Open `index.html` in any modern browser.

No installation or configuration is required.

### Method 2: Local Development Server

Using Node.js:

```bash
npx serve .
```

Using Python:

```bash
python -m http.server 8000
```

Open:

```
http://localhost:8000
```

---

## 📚 Algorithms Implemented

### Page Replacement Algorithms

* FIFO
* LRU
* Optimal

### Memory Allocation Algorithms

* First-Fit
* Best-Fit
* Worst-Fit

---

## 🎯 Educational Concepts Covered

### Page Fault

Occurs when a requested page is not present in physical memory.

### Page Hit

Occurs when the requested page is already available in memory.

### Hit Ratio

Measures the efficiency of a page replacement algorithm.

### External Fragmentation

Free memory exists but is divided into non-contiguous blocks.

### Memory Compaction

Moves allocated segments together to create a larger contiguous free space.

---

## 📂 Project Structure

```
memory-management-lab/
│
├── index.html
├── style.css
├── script.js
├── assets/
└── README.md
```

---

## 🎓 Applications

* Operating System Laboratory Experiments
* Academic Projects
* Learning Memory Management Concepts
* Visualizing Paging and Segmentation Algorithms




