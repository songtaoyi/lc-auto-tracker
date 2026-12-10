const WORKFLOW_YAML = "name: AI Review & Repository Index Sync\n\non:\n  push:\n    paths:\n      - 'solutions/**/solution.*'\n      - 'solutions/**/README.md'\n\npermissions:\n  contents: write\n\njobs:\n  review-and-index:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Checkout repository\n        uses: actions/checkout@v4\n        with:\n          fetch-depth: 2\n\n      - name: Run AI Complexity Review & Rebuild Multi-View Indexes\n        env:\n          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}\n          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}\n          DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}\n          GLM_API_KEY: ${{ secrets.GLM_API_KEY }}\n          GLM_MODEL: ${{ vars.GLM_MODEL || 'glm-5.3-flashx' }}\n          GLM_BASE_URL: ${{ vars.GLM_BASE_URL || '' }}\n        run: |\n          python3 - << 'PY'\n          import os, re, subprocess, json, urllib.request\n\n          # ------------------------------------------------------------------\n          # 1. NeetCode 150 & Blind 75 Metadata Catalog (id: (title, diff, topic, slug, is_b75))\n          # ------------------------------------------------------------------\n          NC150 = {\n              217: (\"Contains Duplicate\", \"Easy\", \"Arrays & Hashing\", \"contains-duplicate\", True),\n              242: (\"Valid Anagram\", \"Easy\", \"Arrays & Hashing\", \"valid-anagram\", True),\n              1: (\"Two Sum\", \"Easy\", \"Arrays & Hashing\", \"two-sum\", True),\n              49: (\"Group Anagrams\", \"Medium\", \"Arrays & Hashing\", \"group-anagrams\", True),\n              347: (\"Top K Frequent Elements\", \"Medium\", \"Arrays & Hashing\", \"top-k-frequent-elements\", True),\n              271: (\"Encode and Decode Strings\", \"Medium\", \"Arrays & Hashing\", \"encode-and-decode-strings\", True),\n              238: (\"Product of Array Except Self\", \"Medium\", \"Arrays & Hashing\", \"product-of-array-except-self\", True),\n              36: (\"Valid Sudoku\", \"Medium\", \"Arrays & Hashing\", \"valid-sudoku\", False),\n              128: (\"Longest Consecutive Sequence\", \"Medium\", \"Arrays & Hashing\", \"longest-consecutive-sequence\", True),\n              125: (\"Valid Palindrome\", \"Easy\", \"Two Pointers\", \"valid-palindrome\", True),\n              167: (\"Two Sum II\", \"Medium\", \"Two Pointers\", \"two-sum-ii-input-array-is-sorted\", False),\n              15: (\"3Sum\", \"Medium\", \"Two Pointers\", \"3sum\", True),\n              11: (\"Container With Most Water\", \"Medium\", \"Two Pointers\", \"container-with-most-water\", True),\n              42: (\"Trapping Rain Water\", \"Hard\", \"Two Pointers\", \"trapping-rain-water\", False),\n              121: (\"Best Time to Buy and Sell Stock\", \"Easy\", \"Sliding Window\", \"best-time-to-buy-and-sell-stock\", True),\n              3: (\"Longest Substring Without Repeating Characters\", \"Medium\", \"Sliding Window\", \"longest-substring-without-repeating-characters\", True),\n              424: (\"Longest Repeating Character Replacement\", \"Medium\", \"Sliding Window\", \"longest-repeating-character-replacement\", True),\n              567: (\"Permutation in String\", \"Medium\", \"Sliding Window\", \"permutation-in-string\", False),\n              76: (\"Minimum Window Substring\", \"Hard\", \"Sliding Window\", \"minimum-window-substring\", True),\n              239: (\"Sliding Window Maximum\", \"Hard\", \"Sliding Window\", \"sliding-window-maximum\", False),\n              20: (\"Valid Parentheses\", \"Easy\", \"Stack\", \"valid-parentheses\", True),\n              155: (\"Min Stack\", \"Medium\", \"Stack\", \"min-stack\", False),\n              150: (\"Evaluate Reverse Polish Notation\", \"Medium\", \"Stack\", \"evaluate-reverse-polish-notation\", False),\n              22: (\"Generate Parentheses\", \"Medium\", \"Stack\", \"generate-parentheses\", False),\n              739: (\"Daily Temperatures\", \"Medium\", \"Stack\", \"daily-temperatures\", False),\n              853: (\"Car Fleet\", \"Medium\", \"Stack\", \"car-fleet\", False),\n              84: (\"Largest Rectangle in Histogram\", \"Hard\", \"Stack\", \"largest-rectangle-in-histogram\", False),\n              704: (\"Binary Search\", \"Easy\", \"Binary Search\", \"binary-search\", False),\n              74: (\"Search a 2D Matrix\", \"Medium\", \"Binary Search\", \"search-a-2d-matrix\", False),\n              875: (\"Koko Eating Bananas\", \"Medium\", \"Binary Search\", \"koko-eating-bananas\", False),\n              153: (\"Find Minimum in Rotated Sorted Array\", \"Medium\", \"Binary Search\", \"find-minimum-in-rotated-sorted-array\", True),\n              33: (\"Search in Rotated Sorted Array\", \"Medium\", \"Binary Search\", \"search-in-rotated-sorted-array\", True),\n              981: (\"Time Based Key-Value Store\", \"Medium\", \"Binary Search\", \"time-based-key-value-store\", False),\n              4: (\"Median of Two Sorted Arrays\", \"Hard\", \"Binary Search\", \"median-of-two-sorted-arrays\", False),\n              206: (\"Reverse Linked List\", \"Easy\", \"Linked List\", \"reverse-linked-list\", True),\n              21: (\"Merge Two Sorted Lists\", \"Easy\", \"Linked List\", \"merge-two-sorted-lists\", True),\n              141: (\"Linked List Cycle\", \"Easy\", \"Linked List\", \"linked-list-cycle\", True),\n              143: (\"Reorder List\", \"Medium\", \"Linked List\", \"reorder-list\", True),\n              19: (\"Remove Nth Node From End of List\", \"Medium\", \"Linked List\", \"remove-nth-node-from-end-of-list\", True),\n              138: (\"Copy List with Random Pointer\", \"Medium\", \"Linked List\", \"copy-list-with-random-pointer\", False),\n              2: (\"Add Two Numbers\", \"Medium\", \"Linked List\", \"add-two-numbers\", False),\n              287: (\"Find the Duplicate Number\", \"Medium\", \"Linked List\", \"find-the-duplicate-number\", False),\n              146: (\"LRU Cache\", \"Medium\", \"Linked List\", \"lru-cache\", False),\n              23: (\"Merge k Sorted Lists\", \"Hard\", \"Linked List\", \"merge-k-sorted-lists\", True),\n              25: (\"Reverse Nodes in k-Group\", \"Hard\", \"Linked List\", \"reverse-nodes-in-k-group\", False),\n              226: (\"Invert Binary Tree\", \"Easy\", \"Trees\", \"invert-binary-tree\", True),\n              104: (\"Maximum Depth of Binary Tree\", \"Easy\", \"Trees\", \"maximum-depth-of-binary-tree\", True),\n              543: (\"Diameter of Binary Tree\", \"Easy\", \"Trees\", \"diameter-of-binary-tree\", False),\n              110: (\"Balanced Binary Tree\", \"Easy\", \"Trees\", \"balanced-binary-tree\", False),\n              100: (\"Same Tree\", \"Easy\", \"Trees\", \"same-tree\", True),\n              572: (\"Subtree of Another Tree\", \"Easy\", \"Trees\", \"subtree-of-another-tree\", True),\n              235: (\"Lowest Common Ancestor of a BST\", \"Medium\", \"Trees\", \"lowest-common-ancestor-of-a-binary-search-tree\", True),\n              102: (\"Binary Tree Level Order Traversal\", \"Medium\", \"Trees\", \"binary-tree-level-order-traversal\", True),\n              199: (\"Binary Tree Right Side View\", \"Medium\", \"Trees\", \"binary-tree-right-side-view\", False),\n              1448: (\"Count Good Nodes in Binary Tree\", \"Medium\", \"Trees\", \"count-good-nodes-in-binary-tree\", False),\n              98: (\"Validate Binary Search Tree\", \"Medium\", \"Trees\", \"validate-binary-search-tree\", True),\n              230: (\"Kth Smallest Element in a BST\", \"Medium\", \"Trees\", \"kth-smallest-element-in-a-bst\", True),\n              105: (\"Construct Binary Tree from Preorder and Inorder\", \"Medium\", \"Trees\", \"construct-binary-tree-from-preorder-and-inorder-traversal\", True),\n              124: (\"Binary Tree Maximum Path Sum\", \"Hard\", \"Trees\", \"binary-tree-maximum-path-sum\", True),\n              297: (\"Serialize and Deserialize Binary Tree\", \"Hard\", \"Trees\", \"serialize-and-deserialize-binary-tree\", True),\n              208: (\"Implement Trie (Prefix Tree)\", \"Medium\", \"Tries\", \"implement-trie-prefix-tree\", True),\n              211: (\"Design Add and Search Words Data Structure\", \"Medium\", \"Tries\", \"design-add-and-search-words-data-structure\", True),\n              212: (\"Word Search II\", \"Hard\", \"Tries\", \"word-search-ii\", True),\n              703: (\"Kth Largest Element in a Stream\", \"Easy\", \"Heap / Priority Queue\", \"kth-largest-element-in-a-stream\", False),\n              1046: (\"Last Stone Weight\", \"Easy\", \"Heap / Priority Queue\", \"last-stone-weight\", False),\n              973: (\"K Closest Points to Origin\", \"Medium\", \"Heap / Priority Queue\", \"k-closest-points-to-origin\", False),\n              215: (\"Kth Largest Element in an Array\", \"Medium\", \"Heap / Priority Queue\", \"kth-largest-element-in-an-array\", False),\n              621: (\"Task Scheduler\", \"Medium\", \"Heap / Priority Queue\", \"task-scheduler\", False),\n              355: (\"Design Twitter\", \"Medium\", \"Heap / Priority Queue\", \"design-twitter\", False),\n              295: (\"Find Median from Data Stream\", \"Hard\", \"Heap / Priority Queue\", \"find-median-from-data-stream\", True),\n              78: (\"Subsets\", \"Medium\", \"Backtracking\", \"subsets\", False),\n              39: (\"Combination Sum\", \"Medium\", \"Backtracking\", \"combination-sum\", True),\n              46: (\"Permutations\", \"Medium\", \"Backtracking\", \"permutations\", False),\n              90: (\"Subsets II\", \"Medium\", \"Backtracking\", \"subsets-ii\", False),\n              40: (\"Combination Sum II\", \"Medium\", \"Backtracking\", \"combination-sum-ii\", False),\n              79: (\"Word Search\", \"Medium\", \"Backtracking\", \"word-search\", True),\n              131: (\"Palindrome Partitioning\", \"Medium\", \"Backtracking\", \"palindrome-partitioning\", False),\n              17: (\"Letter Combinations of a Phone Number\", \"Medium\", \"Backtracking\", \"letter-combinations-of-a-phone-number\", False),\n              51: (\"N-Queens\", \"Hard\", \"Backtracking\", \"n-queens\", False),\n              200: (\"Number of Islands\", \"Medium\", \"Graphs\", \"number-of-islands\", True),\n              695: (\"Max Area of Island\", \"Medium\", \"Graphs\", \"max-area-of-island\", False),\n              133: (\"Clone Graph\", \"Medium\", \"Graphs\", \"clone-graph\", True),\n              286: (\"Walls and Gates\", \"Medium\", \"Graphs\", \"walls-and-gates\", False),\n              994: (\"Rotting Oranges\", \"Medium\", \"Graphs\", \"rotting-oranges\", False),\n              417: (\"Pacific Atlantic Water Flow\", \"Medium\", \"Graphs\", \"pacific-atlantic-water-flow\", True),\n              130: (\"Surrounded Regions\", \"Medium\", \"Graphs\", \"surrounded-regions\", False),\n              207: (\"Course Schedule\", \"Medium\", \"Graphs\", \"course-schedule\", True),\n              210: (\"Course Schedule II\", \"Medium\", \"Graphs\", \"course-schedule-ii\", False),\n              261: (\"Graph Valid Tree\", \"Medium\", \"Graphs\", \"graph-valid-tree\", True),\n              323: (\"Number of Connected Components in an Undirected Graph\", \"Medium\", \"Graphs\", \"number-of-connected-components-in-an-undirected-graph\", True),\n              684: (\"Redundant Connection\", \"Medium\", \"Graphs\", \"redundant-connection\", False),\n              127: (\"Word Ladder\", \"Hard\", \"Graphs\", \"word-ladder\", False),\n              332: (\"Reconstruct Itinerary\", \"Hard\", \"Advanced Graphs\", \"reconstruct-itinerary\", False),\n              1584: (\"Min Cost to Connect All Points\", \"Medium\", \"Advanced Graphs\", \"min-cost-to-connect-all-points\", False),\n              743: (\"Network Delay Time\", \"Medium\", \"Advanced Graphs\", \"network-delay-time\", False),\n              778: (\"Swim in Rising Water\", \"Hard\", \"Advanced Graphs\", \"swim-in-rising-water\", False),\n              269: (\"Alien Dictionary\", \"Hard\", \"Advanced Graphs\", \"alien-dictionary\", True),\n              787: (\"Cheapest Flights Within K Stops\", \"Medium\", \"Advanced Graphs\", \"cheapest-flights-within-k-stops\", False),\n              70: (\"Climbing Stairs\", \"Easy\", \"1-D DP\", \"climbing-stairs\", True),\n              746: (\"Min Cost Climbing Stairs\", \"Easy\", \"1-D DP\", \"min-cost-climbing-stairs\", False),\n              198: (\"House Robber\", \"Medium\", \"1-D DP\", \"house-robber\", True),\n              213: (\"House Robber II\", \"Medium\", \"1-D DP\", \"house-robber-ii\", True),\n              5: (\"Longest Palindromic Substring\", \"Medium\", \"1-D DP\", \"longest-palindromic-substring\", True),\n              647: (\"Palindromic Substrings\", \"Medium\", \"1-D DP\", \"palindromic-substrings\", True),\n              91: (\"Decode Ways\", \"Medium\", \"1-D DP\", \"decode-ways\", True),\n              322: (\"Coin Change\", \"Medium\", \"1-D DP\", \"coin-change\", True),\n              152: (\"Maximum Product Subarray\", \"Medium\", \"1-D DP\", \"maximum-product-subarray\", True),\n              139: (\"Word Break\", \"Medium\", \"1-D DP\", \"word-break\", True),\n              300: (\"Longest Increasing Subsequence\", \"Medium\", \"1-D DP\", \"longest-increasing-subsequence\", True),\n              416: (\"Partition Equal Subset Sum\", \"Medium\", \"1-D DP\", \"partition-equal-subset-sum\", False),\n              62: (\"Unique Paths\", \"Medium\", \"2-D DP\", \"unique-paths\", True),\n              1143: (\"Longest Common Subsequence\", \"Medium\", \"2-D DP\", \"longest-common-subsequence\", True),\n              309: (\"Best Time to Buy and Sell Stock with Cooldown\", \"Medium\", \"2-D DP\", \"best-time-to-buy-and-sell-stock-with-cooldown\", False),\n              518: (\"Coin Change II\", \"Medium\", \"2-D DP\", \"coin-change-ii\", False),\n              494: (\"Target Sum\", \"Medium\", \"2-D DP\", \"target-sum\", False),\n              97: (\"Interleaving String\", \"Medium\", \"2-D DP\", \"interleaving-string\", False),\n              329: (\"Longest Increasing Path in a Matrix\", \"Hard\", \"2-D DP\", \"longest-increasing-path-in-a-matrix\", False),\n              115: (\"Distinct Subsequences\", \"Hard\", \"2-D DP\", \"distinct-subsequences\", False),\n              72: (\"Edit Distance\", \"Medium\", \"2-D DP\", \"edit-distance\", False),\n              312: (\"Burst Balloons\", \"Hard\", \"2-D DP\", \"burst-balloons\", False),\n              10: (\"Regular Expression Matching\", \"Hard\", \"2-D DP\", \"regular-expression-matching\", False),\n              53: (\"Maximum Subarray\", \"Medium\", \"Greedy\", \"maximum-subarray\", True),\n              55: (\"Jump Game\", \"Medium\", \"Greedy\", \"jump-game\", True),\n              45: (\"Jump Game II\", \"Medium\", \"Greedy\", \"jump-game-ii\", False),\n              134: (\"Gas Station\", \"Medium\", \"Greedy\", \"gas-station\", False),\n              846: (\"Hand of Straights\", \"Medium\", \"Greedy\", \"hand-of-straights\", False),\n              1899: (\"Merge Triplets to Form Target Triplet\", \"Medium\", \"Greedy\", \"merge-triplets-to-form-target-triplet\", False),\n              763: (\"Partition Labels\", \"Medium\", \"Greedy\", \"partition-labels\", False),\n              678: (\"Valid Parenthesis String\", \"Medium\", \"Greedy\", \"valid-parenthesis-string\", False),\n              57: (\"Insert Interval\", \"Medium\", \"Intervals\", \"insert-interval\", True),\n              56: (\"Merge Intervals\", \"Medium\", \"Intervals\", \"merge-intervals\", True),\n              435: (\"Non-overlapping Intervals\", \"Medium\", \"Intervals\", \"non-overlapping-intervals\", True),\n              252: (\"Meeting Rooms\", \"Easy\", \"Intervals\", \"meeting-rooms\", True),\n              253: (\"Meeting Rooms II\", \"Medium\", \"Intervals\", \"meeting-rooms-ii\", True),\n              1851: (\"Minimum Interval to Include Each Query\", \"Hard\", \"Intervals\", \"minimum-interval-to-include-each-query\", False),\n              48: (\"Rotate Image\", \"Medium\", \"Math & Geometry\", \"rotate-image\", True),\n              54: (\"Spiral Matrix\", \"Medium\", \"Math & Geometry\", \"spiral-matrix\", True),\n              73: (\"Set Matrix Zeroes\", \"Medium\", \"Math & Geometry\", \"set-matrix-zeroes\", True),\n              202: (\"Happy Number\", \"Easy\", \"Math & Geometry\", \"happy-number\", False),\n              66: (\"Plus One\", \"Easy\", \"Math & Geometry\", \"plus-one\", False),\n              50: (\"Pow(x, n)\", \"Medium\", \"Math & Geometry\", \"powx-n\", False),\n              43: (\"Multiply Strings\", \"Medium\", \"Math & Geometry\", \"multiply-strings\", False),\n              2013: (\"Detect Squares\", \"Medium\", \"Math & Geometry\", \"detect-squares\", False),\n              136: (\"Single Number\", \"Easy\", \"Bit Manipulation\", \"single-number\", False),\n              191: (\"Number of 1 Bits\", \"Easy\", \"Bit Manipulation\", \"number-of-1-bits\", True),\n              338: (\"Counting Bits\", \"Easy\", \"Bit Manipulation\", \"counting-bits\", True),\n              190: (\"Reverse Bits\", \"Easy\", \"Bit Manipulation\", \"reverse-bits\", True),\n              268: (\"Missing Number\", \"Easy\", \"Bit Manipulation\", \"missing-number\", True),\n              371: (\"Sum of Two Integers\", \"Medium\", \"Bit Manipulation\", \"sum-of-two-integers\", True),\n              7: (\"Reverse Integer\", \"Medium\", \"Bit Manipulation\", \"reverse-integer\", False),\n          }\n          SLUG_TO_ID = {v[3]: k for k, v in NC150.items()}\n\n          # ------------------------------------------------------------------\n          # 2. Optional AI Complexity Review for Newly Pushed Solution Files\n          # ------------------------------------------------------------------\n          try:\n              changed = subprocess.check_output(\n                  [\"git\", \"diff\", \"--name-only\", \"HEAD~1\", \"HEAD\"]\n              ).decode(\"utf-8\").splitlines()\n          except Exception:\n              changed = []\n\n          sol_files = [f for f in changed if f.startswith(\"solutions/\") and \"/solution.\" in f and os.path.exists(f)]\n          gemini_key = os.environ.get(\"GEMINI_API_KEY\", \"\").strip()\n          openai_key = os.environ.get(\"OPENAI_API_KEY\", \"\").strip()\n          deepseek_key = os.environ.get(\"DEEPSEEK_API_KEY\", \"\").strip()\n          glm_key = os.environ.get(\"GLM_API_KEY\", \"\").strip()\n          glm_model = os.environ.get(\"GLM_MODEL\", \"glm-5.3-flashx\").strip()\n          glm_base_url = os.environ.get(\"GLM_BASE_URL\", \"\").strip()\n\n          def call_llm(prompt_text):\n              if gemini_key:\n                  url = f\"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}\"\n                  body = json.dumps({\"contents\": [{\"parts\": [{\"text\": prompt_text}]}]}).encode(\"utf-8\")\n                  req = urllib.request.Request(url, data=body, headers={\"Content-Type\": \"application/json\"})\n                  with urllib.request.urlopen(req, timeout=45) as resp:\n                      data = json.loads(resp.read().decode(\"utf-8\"))\n                      return data[\"candidates\"][0][\"content\"][\"parts\"][0][\"text\"]\n              elif glm_key:\n                  glm_headers = {\n                      \"Content-Type\": \"application/json\",\n                      \"Authorization\": f\"Bearer {glm_key}\"\n                  }\n                  glm_url_candidates = ([glm_base_url] if glm_base_url else []) + [\n                      \"https://open.bigmodel.cn/api/paas/v4/chat/completions\",\n                      \"https://open.bigmodel.cn/api/coding/paas/v4/chat/completions\",\n                      \"https://api.z.ai/api/paas/v4/chat/completions\",\n                      \"https://api.z.ai/api/coding/paas/v4/chat/completions\"\n                  ]\n                  glm_url_candidates = list(dict.fromkeys(glm_url_candidates))\n                  for glm_url in glm_url_candidates:\n                      try:\n                          body = json.dumps({\n                              \"model\": glm_model,\n                              \"messages\": [{\"role\": \"user\", \"content\": prompt_text}],\n                              \"temperature\": 0.2\n                          }).encode(\"utf-8\")\n                          req = urllib.request.Request(glm_url, data=body, headers=glm_headers)\n                          with urllib.request.urlopen(req, timeout=45) as resp:\n                              data = json.loads(resp.read().decode(\"utf-8\"))\n                              print(f\"GLM call succeeded via {glm_url}\")\n                              return data[\"choices\"][0][\"message\"][\"content\"]\n                      except Exception as glm_exc:\n                          print(f\"GLM endpoint failed ({glm_url}): {glm_exc}\")\n                  raise RuntimeError(\"all GLM endpoints failed (standard paas + coding paas)\")\n              elif deepseek_key or openai_key:\n                  is_ds = bool(deepseek_key)\n                  url = \"https://api.deepseek.com/chat/completions\" if is_ds else \"https://api.openai.com/v1/chat/completions\"\n                  key = deepseek_key if is_ds else openai_key\n                  model = \"deepseek-chat\" if is_ds else \"gpt-4o-mini\"\n                  body = json.dumps({\n                      \"model\": model,\n                      \"messages\": [{\"role\": \"user\", \"content\": prompt_text}],\n                      \"temperature\": 0.2\n                  }).encode(\"utf-8\")\n                  req = urllib.request.Request(url, data=body, headers={\n                      \"Content-Type\": \"application/json\",\n                      \"Authorization\": f\"Bearer {key}\"\n                  })\n                  with urllib.request.urlopen(req, timeout=45) as resp:\n                      data = json.loads(resp.read().decode(\"utf-8\"))\n                      return data[\"choices\"][0][\"message\"][\"content\"]\n              return None\n\n          for sol_path in sol_files:\n              if not (gemini_key or openai_key or deepseek_key or glm_key):\n                  break\n              folder = os.path.dirname(sol_path)\n              readme_path = os.path.join(folder, \"README.md\")\n              with open(sol_path, \"r\", encoding=\"utf-8\") as f:\n                  code = f.read()\n\n              prompt = f\"\"\"\u8bf7\u4f5c\u4e3a\u8d44\u6df1\u7b97\u6cd5\u9762\u8bd5\u5b98\uff0c\u5bf9\u4ee5\u4e0b LeetCode AC \u4ee3\u7801\u8fdb\u884c\u7cbe\u70bc\u5206\u6790\uff08\u7528\u4e2d\u6587 Markdown \u8f93\u51fa\uff0c\u63a7\u5236\u5728 300 \u5b57\u4ee5\u5185\uff09\uff1a\n          1. **\u65f6\u95f4\u590d\u6742\u5ea6**\uff1a\u7ed9\u51fa Big-O \u53ca\u4e00\u53e5\u8bdd\u63a8\u5bfc\uff1b\n          2. **\u7a7a\u95f4\u590d\u6742\u5ea6**\uff1a\u7ed9\u51fa Big-O\uff08\u533a\u5206\u989d\u5916\u8f85\u52a9\u7a7a\u95f4\u4e0e\u8f93\u51fa\u7a7a\u95f4\uff09\uff1b\n          3. **\u6700\u4f18\u6027\u5224\u65ad**\uff1a\u662f\u5426\u5df2\u8fbe\u7406\u8bba\u6700\u4f18\uff1f\u82e5\u975e\u6700\u4f18\u8bf7\u6307\u51fa\u66f4\u4f18\u89e3\u601d\u8def\uff1b\n          4. **\u5de5\u7a0b\u4e0e\u5e38\u6570\u9879\u4f53\u68c0**\uff1a\u68c0\u67e5\u5f15\u7528\u4f20\u53c2(&)\u9632\u6df1\u62f7\u8d1d\u3001\u5bb9\u5668\u9009\u578b\u3001\u6574\u6570\u6ea2\u51fa\u6216\u6781\u7aef\u8fb9\u754c\uff1b\n          5. **30\u79d2\u9762\u8bd5\u53e3\u8ff0\u8bdd\u672f**\uff1a\u63d0\u70bc\u6838\u5fc3\u4e0d\u53d8\u91cf\u4e0e\u590d\u6742\u5ea6\u7ed3\u8bba\u3002\n\n          \u6587\u4ef6\u8def\u5f84: {sol_path}\n          ```\n          {code}\n          ```\"\"\"\n              try:\n                  review = call_llm(prompt)\n              except Exception as exc:\n                  review = None\n                  print(f\"LLM review failed for {sol_path}: {exc}\")\n              if review:\n                  marker = \"<!-- AI-REVIEW-START -->\"\n                  end_marker = \"<!-- AI-REVIEW-END -->\"\n                  block = f\"{marker}\\n## \ud83e\udd16 AI \u590d\u6742\u5ea6\u4e0e\u5de5\u7a0b\u8bc4\u5ba1\\n\\n{review.strip()}\\n{end_marker}\"\n                  existing = \"\"\n                  if os.path.exists(readme_path):\n                      with open(readme_path, \"r\", encoding=\"utf-8\") as f:\n                          existing = f.read()\n                  if marker in existing and end_marker in existing:\n                      updated = existing.split(marker)[0] + block + existing.split(end_marker)[1]\n                  else:\n                      updated = existing.rstrip() + \"\\n\\n\" + block + \"\\n\"\n                  with open(readme_path, \"w\", encoding=\"utf-8\") as f:\n                      f.write(updated)\n\n          # ------------------------------------------------------------------\n          # 3. Scan All solutions/* Folders & Generate Master README + Views\n          # ------------------------------------------------------------------\n          solved = {}\n          if os.path.isdir(\"solutions\"):\n              for dname in sorted(os.listdir(\"solutions\")):\n                  dpath = os.path.join(\"solutions\", dname)\n                  if not os.path.isdir(dpath):\n                      continue\n                  m = re.match(r\"^(\\d+)-(.+)$\", dname)\n                  if m:\n                      qid = int(m.group(1))\n                      slug = m.group(2)\n                  else:\n                      slug = dname\n                      qid = SLUG_TO_ID.get(slug, 0)\n\n                  sol_file = None\n                  for fn in sorted(os.listdir(dpath)):\n                      if fn.startswith(\"solution.\"):\n                          sol_file = fn\n                          break\n\n                  meta = NC150.get(qid)\n                  title = meta[0] if meta else slug.replace(\"-\", \" \").title()\n                  diff = meta[1] if meta else \"-\"\n                  topic = meta[2] if meta else \"Extra / Company\"\n                  is_b75 = meta[4] if meta else False\n                  is_nc150 = qid in NC150\n\n                  date_str, hint_str, rt_str, mem_str, mins_str = \"-\", \"-\", \"-\", \"-\", \"-\"\n                  rm_path = os.path.join(dpath, \"README.md\")\n                  if os.path.exists(rm_path):\n                      with open(rm_path, \"r\", encoding=\"utf-8\") as f:\n                          rm_txt = f.read()\n                      m_title = re.search(r\"^#\\s*\\[(?:\\d+\\.\\s*)?([^\\]]+)\\]\", rm_txt, re.M)\n                      if m_title and not meta:\n                          title = m_title.group(1).strip()\n                      m_hint = re.search(r\"\\*\\*\u72ec\u7acb\u7a0b\u5ea6\\*\\*:\\s*(.+)\", rm_txt)\n                      if m_hint:\n                          hint_str = m_hint.group(1).strip()\n                      m_perf = re.search(r\"\u8fd0\u884c\u7528\u65f6\\s*\\*\\*([^*]+)\\*\\*\\s*\\|\\s*\u5185\u5b58\u6d88\u8017\\s*\\*\\*([^*]+)\\*\\*\", rm_txt)\n                      if m_perf:\n                          rt_str, mem_str = m_perf.group(1).strip(), m_perf.group(2).strip()\n                      m_mins = re.search(r\"\\*\\*\u672c\u8f6e\u51c0\u8017\u65f6\\*\\*:\\s*\\*\\*([^*]+)\\*\\*\", rm_txt)\n                      if m_mins:\n                          mins_str = m_mins.group(1).strip()\n                      tbl_rows = re.findall(r\"^\\|\\s*\u7b2c\\d+\u5237\\s*\\|\\s*([^|]+)\\|\", rm_txt, re.M)\n                      if tbl_rows:\n                          date_str = tbl_rows[-1].strip()\n\n                  key = qid if qid > 0 else (100000 + len(solved))\n                  solved[key] = {\n                      \"qid\": qid,\n                      \"slug\": slug,\n                      \"folder\": f\"solutions/{dname}\",\n                      \"sol_file\": sol_file,\n                      \"title\": title,\n                      \"diff\": diff,\n                      \"topic\": topic,\n                      \"is_b75\": is_b75,\n                      \"is_nc150\": is_nc150,\n                      \"date\": date_str,\n                      \"hint\": hint_str,\n                      \"rt\": rt_str,\n                      \"mem\": mem_str,\n                      \"mins\": mins_str,\n                  }\n\n          os.makedirs(\"docs\", exist_ok=True)\n          b75_total = sum(1 for v in NC150.values() if v[4])\n          b75_done = sum(1 for k, v in solved.items() if v[\"is_b75\"])\n          nc_done = sum(1 for k, v in solved.items() if v[\"is_nc150\"])\n          total_done = len(solved)\n\n          # Topic order\n          topic_order = [\n              \"Arrays & Hashing\", \"Two Pointers\", \"Sliding Window\", \"Stack\",\n              \"Binary Search\", \"Linked List\", \"Trees\", \"Tries\",\n              \"Heap / Priority Queue\", \"Backtracking\", \"Graphs\", \"Advanced Graphs\",\n              \"1-D DP\", \"2-D DP\", \"Greedy\", \"Intervals\",\n              \"Math & Geometry\", \"Bit Manipulation\"\n          ]\n\n          # Build docs/by-topic.md\n          topic_lines = [\n              \"# \ud83d\udcda \u6309\u9898\u578b\u5206\u7c7b\u5237\u9898\u7d22\u5f15 (NeetCode 150 & \u6269\u5c55\u9898\u5e93)\",\n              \"\",\n              f\"- **\u603b\u8ba1\u5df2 AC**: **{total_done}** \u9898 | **NeetCode 150**: **{nc_done}/150** | **Blind 75**: **{b75_done}/{b75_total}**\",\n              \"- **\u8fd4\u56de\u4ed3\u5e93\u9996\u9875**: [README.md](../README.md) | **Blind 75 \u4e13\u5c5e\u6e05\u5355**: [blind-75.md](./blind-75.md)\",\n              \"\"\n          ]\n\n          for tp in topic_order:\n              tp_ids = [qid for qid, meta in NC150.items() if meta[2] == tp]\n              tp_done = sum(1 for qid in tp_ids if qid in solved)\n              topic_lines.append(f\"## {tp} ({tp_done}/{len(tp_ids)})\")\n              topic_lines.append(\"\")\n              topic_lines.append(\"| \u72b6\u6001 | \u9898\u53f7 | \u9898\u76ee\u540d\u79f0 | \u96be\u5ea6 | \u9898\u5355\u6807\u7b7e | \u72ec\u7acb\u7a0b\u5ea6 | AC \u6027\u80fd | \u6e90\u7801\u4e0e\u89e3\u6790 |\")\n              topic_lines.append(\"| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |\")\n              for qid in tp_ids:\n                  t_name, t_diff, _, t_slug, t_b75 = NC150[qid]\n                  list_badge = \"`Blind 75` `NC 150`\" if t_b75 else \"`NC 150`\"\n                  if qid in solved:\n                      s = solved[qid]\n                      code_link = f\"[Code](../{s['folder']}/{s['sol_file']}) \u00b7 [\u8be6\u60c5](../{s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[\u8be6\u60c5](../{s['folder']}/README.md)\"\n                      topic_lines.append(f\"| \u2705 | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_diff} | {list_badge} | {s['hint']} | {s['rt']} | {code_link} |\")\n                  else:\n                      topic_lines.append(f\"| \u2b1c | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_diff} | {list_badge} | \u2014 | \u2014 | \u2014 |\")\n              topic_lines.append(\"\")\n\n          extra_items = [v for v in solved.values() if not v[\"is_nc150\"]]\n          if extra_items:\n              topic_lines.append(f\"## Extra / Company High-Frequency ({len(extra_items)})\")\n              topic_lines.append(\"\")\n              topic_lines.append(\"| \u72b6\u6001 | \u9898\u53f7 | \u9898\u76ee\u540d\u79f0 | \u72ec\u7acb\u7a0b\u5ea6 | AC \u6027\u80fd | \u6e90\u7801\u4e0e\u89e3\u6790 |\")\n              topic_lines.append(\"| :---: | :---: | :--- | :---: | :---: | :---: |\")\n              for s in extra_items:\n                  qid_disp = s[\"qid\"] if s[\"qid\"] > 0 else \"\u2014\"\n                  code_link = f\"[Code](../{s['folder']}/{s['sol_file']}) \u00b7 [\u8be6\u60c5](../{s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[\u8be6\u60c5](../{s['folder']}/README.md)\"\n                  topic_lines.append(f\"| \u2705 | {qid_disp} | [{s['title']}](https://leetcode.com/problems/{s['slug']}/) | {s['hint']} | {s['rt']} | {code_link} |\")\n              topic_lines.append(\"\")\n\n          with open(\"docs/by-topic.md\", \"w\", encoding=\"utf-8\") as f:\n              f.write(\"\\n\".join(topic_lines))\n\n          # Build docs/blind-75.md\n          b75_lines = [\n              \"# \ud83c\udfaf Blind 75 \u6838\u5fc3\u901a\u5173\u8fdb\u5ea6\u6e05\u5355\",\n              \"\",\n              f\"- **\u5f53\u524d\u8fdb\u5ea6**: **{b75_done} / {b75_total}** ({round(b75_done * 100 / b75_total, 1)}%)\",\n              \"- **\u8fd4\u56de\u4ed3\u5e93\u9996\u9875**: [README.md](../README.md) | **\u6309 18 \u5927\u9898\u578b\u5206\u7c7b**: [by-topic.md](./by-topic.md)\",\n              \"\",\n              \"| \u72b6\u6001 | \u9898\u53f7 | \u9898\u76ee\u540d\u79f0 | \u6240\u5c5e\u9898\u578b | \u96be\u5ea6 | \u72ec\u7acb\u7a0b\u5ea6 | \u51c0\u8017\u65f6 | AC \u6027\u80fd | \u6e90\u7801\u4e0e\u89e3\u6790 |\",\n              \"| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |\"\n          ]\n          for qid, meta in NC150.items():\n              if not meta[4]:\n                  continue\n              t_name, t_diff, t_topic, t_slug, _ = meta\n              if qid in solved:\n                  s = solved[qid]\n                  code_link = f\"[Code](../{s['folder']}/{s['sol_file']}) \u00b7 [\u8be6\u60c5](../{s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[\u8be6\u60c5](../{s['folder']}/README.md)\"\n                  b75_lines.append(f\"| \u2705 | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_topic} | {t_diff} | {s['hint']} | {s['mins']} | {s['rt']} | {code_link} |\")\n              else:\n                  b75_lines.append(f\"| \u2b1c | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_topic} | {t_diff} | \u2014 | \u2014 | \u2014 | \u2014 |\")\n\n          with open(\"docs/blind-75.md\", \"w\", encoding=\"utf-8\") as f:\n              f.write(\"\\n\".join(b75_lines) + \"\\n\")\n\n          # Build Root README.md\n          root_lines = [\n              \"# \ud83d\ude80 LeetCode Solutions & Telemetry Archive\",\n              \"\",\n              \"> \u7531 **LC Auto Tracker** \u5168\u81ea\u52a8\u540c\u6b65\u5f52\u6863\uff1a\u6bcf\u6b21 AC \u81ea\u52a8\u63a8\u9001\u6e90\u7801\u3001\u5224\u9898\u6027\u80fd Beats\u3001\u62a5\u9519\u8f68\u8ff9\u4e0e AI \u590d\u6742\u5ea6\u8bc4\u5ba1\u3002\",\n              \"\",\n              \"## \ud83d\udcca \u5237\u9898\u603b\u8fdb\u5ea6\u770b\u677f\",\n              \"\",\n              \"| \u9898\u5355\u7ef4\u5ea6 | \u5df2\u5b8c\u6210 | \u603b\u9898\u6570 | \u5b8c\u6210\u7387 | \u5feb\u6377\u5bfc\u822a |\",\n              \"| :--- | :---: | :---: | :---: | :--- |\",\n              f\"| **Blind 75 \u6838\u5fc3\u9898\u5355** | **{b75_done}** | {b75_total} | **{round(b75_done * 100 / b75_total, 1)}%** | [\u67e5\u770b Blind 75 \u4e13\u5c5e\u6e05\u5355 \u2192](docs/blind-75.md) |\",\n              f\"| **NeetCode 150 \u5b8c\u6574\u9898\u5355** | **{nc_done}** | 150 | **{round(nc_done * 100 / 150, 1)}%** | [\u6309 18 \u5927\u9898\u578b\u5206\u7c7b\u6d4f\u89c8 \u2192](docs/by-topic.md) |\",\n              f\"| **\u5168\u4ed3\u5e93\u7d2f\u8ba1 AC \u9898\u76ee** | **{total_done}** | \u2014 | \u2014 | \u5305\u542b\u9898\u5355\u5916\u6bcf\u65e5\u4e00\u9898 / \u516c\u53f8\u9ad8\u9891\u9898 |\",\n              \"\",\n              \"## \ud83e\udde9 \u5404\u9898\u578b\u5b8c\u6210\u5ea6\u901f\u89c8\",\n              \"\",\n              \"| \u6240\u5c5e\u9898\u578b (Pattern) | \u8fdb\u5ea6 | \u5b8c\u6210\u7387 | \u6240\u5c5e\u9898\u578b (Pattern) | \u8fdb\u5ea6 | \u5b8c\u6210\u7387 |\",\n              \"| :--- | :---: | :---: | :--- | :---: | :---: |\"\n          ]\n\n          for idx in range(0, len(topic_order), 2):\n              tp1 = topic_order[idx]\n              ids1 = [q for q, m in NC150.items() if m[2] == tp1]\n              d1 = sum(1 for q in ids1 if q in solved)\n              p1 = f\"{round(d1 * 100 / len(ids1))}%\"\n\n              if idx + 1 < len(topic_order):\n                  tp2 = topic_order[idx + 1]\n                  ids2 = [q for q, m in NC150.items() if m[2] == tp2]\n                  d2 = sum(1 for q in ids2 if q in solved)\n                  p2 = f\"{round(d2 * 100 / len(ids2))}%\"\n                  root_lines.append(f\"| [{tp1}](docs/by-topic.md) | {d1}/{len(ids1)} | {p1} | [{tp2}](docs/by-topic.md) | {d2}/{len(ids2)} | {p2} |\")\n              else:\n                  root_lines.append(f\"| [{tp1}](docs/by-topic.md) | {d1}/{len(ids1)} | {p1} | \u2014 | \u2014 | \u2014 |\")\n\n          root_lines.extend([\n              \"\",\n              \"## \ud83d\uddc2\ufe0f \u5df2\u901a\u8fc7\u9898\u76ee\u603b\u76ee\u5f55\uff08\u6309\u9898\u53f7\u6392\u5e8f\uff09\",\n              \"\",\n              \"| \u9898\u53f7 | \u9898\u76ee\u540d\u79f0 | \u6240\u5c5e\u9898\u578b | \u9898\u5355 | \u72ec\u7acb\u7a0b\u5ea6 | \u6700\u8fd1\u65e5\u671f | AC \u6027\u80fd (\u7528\u65f6 / \u5185\u5b58) | \u4ee3\u7801\u4e0e\u8bc4\u5ba1 |\",\n              \"| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |\"\n          ])\n\n          for k in sorted(solved.keys()):\n              s = solved[k]\n              qid_disp = s[\"qid\"] if s[\"qid\"] > 0 else \"\u2014\"\n              badges = []\n              if s[\"is_b75\"]:\n                  badges.append(\"`B75`\")\n              if s[\"is_nc150\"]:\n                  badges.append(\"`NC150`\")\n              badge_str = \" \".join(badges) if badges else \"`Extra`\"\n              perf = f\"{s['rt']} / {s['mem']}\" if s[\"rt\"] != \"-\" else \"-\"\n              links = f\"[Code]({s['folder']}/{s['sol_file']}) \u00b7 [README]({s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[README]({s['folder']}/README.md)\"\n              root_lines.append(f\"| {qid_disp} | [{s['title']}](https://leetcode.com/problems/{s['slug']}/) | {s['topic']} | {badge_str} | {s['hint']} | {s['date']} | {perf} | {links} |\")\n\n          with open(\"README.md\", \"w\", encoding=\"utf-8\") as f:\n              f.write(\"\\n\".join(root_lines) + \"\\n\")\n          PY\n\n      - name: Commit Updated Indexes & AI Review\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          git add README.md docs/ solutions/**/README.md\n          git diff --cached --quiet || git commit -m \"docs(sync): update root README, topic indexes & AI review\"\n          git push\n";
const NC150_META = { "217": ["Contains Duplicate", "Easy", "Arrays & Hashing", "contains-duplicate", 1], "242": ["Valid Anagram", "Easy", "Arrays & Hashing", "valid-anagram", 1], "1": ["Two Sum", "Easy", "Arrays & Hashing", "two-sum", 1], "49": ["Group Anagrams", "Medium", "Arrays & Hashing", "group-anagrams", 1], "347": ["Top K Frequent Elements", "Medium", "Arrays & Hashing", "top-k-frequent-elements", 1], "271": ["Encode and Decode Strings", "Medium", "Arrays & Hashing", "encode-and-decode-strings", 1], "238": ["Product of Array Except Self", "Medium", "Arrays & Hashing", "product-of-array-except-self", 1], "36": ["Valid Sudoku", "Medium", "Arrays & Hashing", "valid-sudoku", 0], "128": ["Longest Consecutive Sequence", "Medium", "Arrays & Hashing", "longest-consecutive-sequence", 1], "125": ["Valid Palindrome", "Easy", "Two Pointers", "valid-palindrome", 1], "167": ["Two Sum II", "Medium", "Two Pointers", "two-sum-ii-input-array-is-sorted", 0], "15": ["3Sum", "Medium", "Two Pointers", "3sum", 1], "11": ["Container With Most Water", "Medium", "Two Pointers", "container-with-most-water", 1], "42": ["Trapping Rain Water", "Hard", "Two Pointers", "trapping-rain-water", 0], "121": ["Best Time to Buy and Sell Stock", "Easy", "Sliding Window", "best-time-to-buy-and-sell-stock", 1], "3": ["Longest Substring Without Repeating Characters", "Medium", "Sliding Window", "longest-substring-without-repeating-characters", 1], "424": ["Longest Repeating Character Replacement", "Medium", "Sliding Window", "longest-repeating-character-replacement", 1], "567": ["Permutation in String", "Medium", "Sliding Window", "permutation-in-string", 0], "76": ["Minimum Window Substring", "Hard", "Sliding Window", "minimum-window-substring", 1], "239": ["Sliding Window Maximum", "Hard", "Sliding Window", "sliding-window-maximum", 0], "20": ["Valid Parentheses", "Easy", "Stack", "valid-parentheses", 1], "155": ["Min Stack", "Medium", "Stack", "min-stack", 0], "150": ["Evaluate Reverse Polish Notation", "Medium", "Stack", "evaluate-reverse-polish-notation", 0], "22": ["Generate Parentheses", "Medium", "Stack", "generate-parentheses", 0], "739": ["Daily Temperatures", "Medium", "Stack", "daily-temperatures", 0], "853": ["Car Fleet", "Medium", "Stack", "car-fleet", 0], "84": ["Largest Rectangle in Histogram", "Hard", "Stack", "largest-rectangle-in-histogram", 0], "704": ["Binary Search", "Easy", "Binary Search", "binary-search", 0], "74": ["Search a 2D Matrix", "Medium", "Binary Search", "search-a-2d-matrix", 0], "875": ["Koko Eating Bananas", "Medium", "Binary Search", "koko-eating-bananas", 0], "153": ["Find Minimum in Rotated Sorted Array", "Medium", "Binary Search", "find-minimum-in-rotated-sorted-array", 1], "33": ["Search in Rotated Sorted Array", "Medium", "Binary Search", "search-in-rotated-sorted-array", 1], "981": ["Time Based Key-Value Store", "Medium", "Binary Search", "time-based-key-value-store", 0], "4": ["Median of Two Sorted Arrays", "Hard", "Binary Search", "median-of-two-sorted-arrays", 0], "206": ["Reverse Linked List", "Easy", "Linked List", "reverse-linked-list", 1], "21": ["Merge Two Sorted Lists", "Easy", "Linked List", "merge-two-sorted-lists", 1], "141": ["Linked List Cycle", "Easy", "Linked List", "linked-list-cycle", 1], "143": ["Reorder List", "Medium", "Linked List", "reorder-list", 1], "19": ["Remove Nth Node From End of List", "Medium", "Linked List", "remove-nth-node-from-end-of-list", 1], "138": ["Copy List with Random Pointer", "Medium", "Linked List", "copy-list-with-random-pointer", 0], "2": ["Add Two Numbers", "Medium", "Linked List", "add-two-numbers", 0], "287": ["Find the Duplicate Number", "Medium", "Linked List", "find-the-duplicate-number", 0], "146": ["LRU Cache", "Medium", "Linked List", "lru-cache", 0], "23": ["Merge k Sorted Lists", "Hard", "Linked List", "merge-k-sorted-lists", 1], "25": ["Reverse Nodes in k-Group", "Hard", "Linked List", "reverse-nodes-in-k-group", 0], "226": ["Invert Binary Tree", "Easy", "Trees", "invert-binary-tree", 1], "104": ["Maximum Depth of Binary Tree", "Easy", "Trees", "maximum-depth-of-binary-tree", 1], "543": ["Diameter of Binary Tree", "Easy", "Trees", "diameter-of-binary-tree", 0], "110": ["Balanced Binary Tree", "Easy", "Trees", "balanced-binary-tree", 0], "100": ["Same Tree", "Easy", "Trees", "same-tree", 1], "572": ["Subtree of Another Tree", "Easy", "Trees", "subtree-of-another-tree", 1], "235": ["Lowest Common Ancestor of a BST", "Medium", "Trees", "lowest-common-ancestor-of-a-binary-search-tree", 1], "102": ["Binary Tree Level Order Traversal", "Medium", "Trees", "binary-tree-level-order-traversal", 1], "199": ["Binary Tree Right Side View", "Medium", "Trees", "binary-tree-right-side-view", 0], "1448": ["Count Good Nodes in Binary Tree", "Medium", "Trees", "count-good-nodes-in-binary-tree", 0], "98": ["Validate Binary Search Tree", "Medium", "Trees", "validate-binary-search-tree", 1], "230": ["Kth Smallest Element in a BST", "Medium", "Trees", "kth-smallest-element-in-a-bst", 1], "105": ["Construct Binary Tree from Preorder and Inorder", "Medium", "Trees", "construct-binary-tree-from-preorder-and-inorder-traversal", 1], "124": ["Binary Tree Maximum Path Sum", "Hard", "Trees", "binary-tree-maximum-path-sum", 1], "297": ["Serialize and Deserialize Binary Tree", "Hard", "Trees", "serialize-and-deserialize-binary-tree", 1], "208": ["Implement Trie (Prefix Tree)", "Medium", "Tries", "implement-trie-prefix-tree", 1], "211": ["Design Add and Search Words Data Structure", "Medium", "Tries", "design-add-and-search-words-data-structure", 1], "212": ["Word Search II", "Hard", "Tries", "word-search-ii", 1], "703": ["Kth Largest Element in a Stream", "Easy", "Heap / Priority Queue", "kth-largest-element-in-a-stream", 0], "1046": ["Last Stone Weight", "Easy", "Heap / Priority Queue", "last-stone-weight", 0], "973": ["K Closest Points to Origin", "Medium", "Heap / Priority Queue", "k-closest-points-to-origin", 0], "215": ["Kth Largest Element in an Array", "Medium", "Heap / Priority Queue", "kth-largest-element-in-an-array", 0], "621": ["Task Scheduler", "Medium", "Heap / Priority Queue", "task-scheduler", 0], "355": ["Design Twitter", "Medium", "Heap / Priority Queue", "design-twitter", 0], "295": ["Find Median from Data Stream", "Hard", "Heap / Priority Queue", "find-median-from-data-stream", 1], "78": ["Subsets", "Medium", "Backtracking", "subsets", 0], "39": ["Combination Sum", "Medium", "Backtracking", "combination-sum", 1], "46": ["Permutations", "Medium", "Backtracking", "permutations", 0], "90": ["Subsets II", "Medium", "Backtracking", "subsets-ii", 0], "40": ["Combination Sum II", "Medium", "Backtracking", "combination-sum-ii", 0], "79": ["Word Search", "Medium", "Backtracking", "word-search", 1], "131": ["Palindrome Partitioning", "Medium", "Backtracking", "palindrome-partitioning", 0], "17": ["Letter Combinations of a Phone Number", "Medium", "Backtracking", "letter-combinations-of-a-phone-number", 0], "51": ["N-Queens", "Hard", "Backtracking", "n-queens", 0], "200": ["Number of Islands", "Medium", "Graphs", "number-of-islands", 1], "695": ["Max Area of Island", "Medium", "Graphs", "max-area-of-island", 0], "133": ["Clone Graph", "Medium", "Graphs", "clone-graph", 1], "286": ["Walls and Gates", "Medium", "Graphs", "walls-and-gates", 0], "994": ["Rotting Oranges", "Medium", "Graphs", "rotting-oranges", 0], "417": ["Pacific Atlantic Water Flow", "Medium", "Graphs", "pacific-atlantic-water-flow", 1], "130": ["Surrounded Regions", "Medium", "Graphs", "surrounded-regions", 0], "207": ["Course Schedule", "Medium", "Graphs", "course-schedule", 1], "210": ["Course Schedule II", "Medium", "Graphs", "course-schedule-ii", 0], "261": ["Graph Valid Tree", "Medium", "Graphs", "graph-valid-tree", 1], "323": ["Number of Connected Components in an Undirected Graph", "Medium", "Graphs", "number-of-connected-components-in-an-undirected-graph", 1], "684": ["Redundant Connection", "Medium", "Graphs", "redundant-connection", 0], "127": ["Word Ladder", "Hard", "Graphs", "word-ladder", 0], "332": ["Reconstruct Itinerary", "Hard", "Advanced Graphs", "reconstruct-itinerary", 0], "1584": ["Min Cost to Connect All Points", "Medium", "Advanced Graphs", "min-cost-to-connect-all-points", 0], "743": ["Network Delay Time", "Medium", "Advanced Graphs", "network-delay-time", 0], "778": ["Swim in Rising Water", "Hard", "Advanced Graphs", "swim-in-rising-water", 0], "269": ["Alien Dictionary", "Hard", "Advanced Graphs", "alien-dictionary", 1], "787": ["Cheapest Flights Within K Stops", "Medium", "Advanced Graphs", "cheapest-flights-within-k-stops", 0], "70": ["Climbing Stairs", "Easy", "1-D DP", "climbing-stairs", 1], "746": ["Min Cost Climbing Stairs", "Easy", "1-D DP", "min-cost-climbing-stairs", 0], "198": ["House Robber", "Medium", "1-D DP", "house-robber", 1], "213": ["House Robber II", "Medium", "1-D DP", "house-robber-ii", 1], "5": ["Longest Palindromic Substring", "Medium", "1-D DP", "longest-palindromic-substring", 1], "647": ["Palindromic Substrings", "Medium", "1-D DP", "palindromic-substrings", 1], "91": ["Decode Ways", "Medium", "1-D DP", "decode-ways", 1], "322": ["Coin Change", "Medium", "1-D DP", "coin-change", 1], "152": ["Maximum Product Subarray", "Medium", "1-D DP", "maximum-product-subarray", 1], "139": ["Word Break", "Medium", "1-D DP", "word-break", 1], "300": ["Longest Increasing Subsequence", "Medium", "1-D DP", "longest-increasing-subsequence", 1], "416": ["Partition Equal Subset Sum", "Medium", "1-D DP", "partition-equal-subset-sum", 0], "62": ["Unique Paths", "Medium", "2-D DP", "unique-paths", 1], "1143": ["Longest Common Subsequence", "Medium", "2-D DP", "longest-common-subsequence", 1], "309": ["Best Time to Buy and Sell Stock with Cooldown", "Medium", "2-D DP", "best-time-to-buy-and-sell-stock-with-cooldown", 0], "518": ["Coin Change II", "Medium", "2-D DP", "coin-change-ii", 0], "494": ["Target Sum", "Medium", "2-D DP", "target-sum", 0], "97": ["Interleaving String", "Medium", "2-D DP", "interleaving-string", 0], "329": ["Longest Increasing Path in a Matrix", "Hard", "2-D DP", "longest-increasing-path-in-a-matrix", 0], "115": ["Distinct Subsequences", "Hard", "2-D DP", "distinct-subsequences", 0], "72": ["Edit Distance", "Medium", "2-D DP", "edit-distance", 0], "312": ["Burst Balloons", "Hard", "2-D DP", "burst-balloons", 0], "10": ["Regular Expression Matching", "Hard", "2-D DP", "regular-expression-matching", 0], "53": ["Maximum Subarray", "Medium", "Greedy", "maximum-subarray", 1], "55": ["Jump Game", "Medium", "Greedy", "jump-game", 1], "45": ["Jump Game II", "Medium", "Greedy", "jump-game-ii", 0], "134": ["Gas Station", "Medium", "Greedy", "gas-station", 0], "846": ["Hand of Straights", "Medium", "Greedy", "hand-of-straights", 0], "1899": ["Merge Triplets to Form Target Triplet", "Medium", "Greedy", "merge-triplets-to-form-target-triplet", 0], "763": ["Partition Labels", "Medium", "Greedy", "partition-labels", 0], "678": ["Valid Parenthesis String", "Medium", "Greedy", "valid-parenthesis-string", 0], "57": ["Insert Interval", "Medium", "Intervals", "insert-interval", 1], "56": ["Merge Intervals", "Medium", "Intervals", "merge-intervals", 1], "435": ["Non-overlapping Intervals", "Medium", "Intervals", "non-overlapping-intervals", 1], "252": ["Meeting Rooms", "Easy", "Intervals", "meeting-rooms", 1], "253": ["Meeting Rooms II", "Medium", "Intervals", "meeting-rooms-ii", 1], "1851": ["Minimum Interval to Include Each Query", "Hard", "Intervals", "minimum-interval-to-include-each-query", 0], "48": ["Rotate Image", "Medium", "Math & Geometry", "rotate-image", 1], "54": ["Spiral Matrix", "Medium", "Math & Geometry", "spiral-matrix", 1], "73": ["Set Matrix Zeroes", "Medium", "Math & Geometry", "set-matrix-zeroes", 1], "202": ["Happy Number", "Easy", "Math & Geometry", "happy-number", 0], "66": ["Plus One", "Easy", "Math & Geometry", "plus-one", 0], "50": ["Pow(x, n)", "Medium", "Math & Geometry", "powx-n", 0], "43": ["Multiply Strings", "Medium", "Math & Geometry", "multiply-strings", 0], "2013": ["Detect Squares", "Medium", "Math & Geometry", "detect-squares", 0], "136": ["Single Number", "Easy", "Bit Manipulation", "single-number", 0], "191": ["Number of 1 Bits", "Easy", "Bit Manipulation", "number-of-1-bits", 1], "338": ["Counting Bits", "Easy", "Bit Manipulation", "counting-bits", 1], "190": ["Reverse Bits", "Easy", "Bit Manipulation", "reverse-bits", 1], "268": ["Missing Number", "Easy", "Bit Manipulation", "missing-number", 1], "371": ["Sum of Two Integers", "Medium", "Bit Manipulation", "sum-of-two-integers", 1], "7": ["Reverse Integer", "Medium", "Bit Manipulation", "reverse-integer", 0] };

const SETTINGS_KEY = 'lc_tracker_settings_v2';
const STORE_KEY = 'lc_tracker_v2_store';

const DEFAULT_SETTINGS = {
  ghEnabled: false,
  ghUpdateIndex: true,
  ghToken: '',
  ghOwner: '',
  ghRepo: 'lc-auto-tracker',
  ghBranch: 'main',
  ghDir: 'solutions',
  aiProvider: 'none',
  aiApiKey: '',
  aiModel: ''
};

const TOPIC_ORDER = [
  'Arrays & Hashing', 'Two Pointers', 'Sliding Window', 'Stack',
  'Binary Search', 'Linked List', 'Trees', 'Tries',
  'Heap / Priority Queue', 'Backtracking', 'Graphs', 'Advanced Graphs',
  '1-D DP', '2-D DP', 'Greedy', 'Intervals',
  'Math & Geometry', 'Bit Manipulation'
];

const SLUG_TO_QID = {};
for (const [idStr, arr] of Object.entries(NC150_META)) {
  SLUG_TO_QID[arr[3]] = Number(idStr);
}

const LANG_EXT_MAP = {
  cpp: 'cpp',
  'c++': 'cpp',
  c: 'c',
  python3: 'py',
  python: 'py',
  java: 'java',
  javascript: 'js',
  typescript: 'ts',
  golang: 'go',
  go: 'go',
  rust: 'rs',
  csharp: 'cs',
  kotlin: 'kt',
  swift: 'swift',
  ruby: 'rb',
  scala: 'scala'
};

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function encodeRepoPath(path) {
  return path.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get([SETTINGS_KEY], (res) => {
      resolve({ ...DEFAULT_SETTINGS, ...(res && res[SETTINGS_KEY] ? res[SETTINGS_KEY] : {}) });
    });
  });
}

async function getStoredRecords() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORE_KEY], (res) => {
      resolve((res && res[STORE_KEY]) || {});
    });
  });
}

async function upsertGitHubFile(settings, filePath, content, commitMessage) {
  const { ghToken, ghOwner, ghRepo, ghBranch } = settings;
  const branch = (ghBranch || 'main').trim();
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(ghOwner.trim())}/${encodeURIComponent(ghRepo.trim())}/contents/${encodeRepoPath(filePath)}`;
  const headers = {
    'Authorization': `Bearer ${ghToken.trim()}`,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  let existingSha = null;
  const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { method: 'GET', headers });
  if (getResp.ok) {
    const info = await getResp.json();
    existingSha = info.sha || null;
  } else if (getResp.status !== 404) {
    const errText = await getResp.text();
    throw new Error(`GitHub GET ${getResp.status}: ${errText.slice(0, 120)}`);
  }

  const bodyObj = {
    message: commitMessage,
    content: utf8ToBase64(content),
    branch
  };
  if (existingSha) bodyObj.sha = existingSha;

  const putResp = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(bodyObj)
  });

  if (!putResp.ok) {
    const errText = await putResp.text();
    throw new Error(`GitHub PUT ${putResp.status}: ${errText.slice(0, 140)}`);
  }
  return await putResp.json();
}

function buildTelemetryReadme(payload) {
  const { slug, qid, title, roundNum, current, attempts } = payload;
  const displayTitle = qid ? `${qid}. ${title}` : title;
  const lcUrl = `https://leetcode.com/problems/${slug}/`;
  const allRounds = [];
  if (Array.isArray(attempts)) {
    attempts.forEach((a) => {
      if ((a.runs || 0) > 0 || (a.submits || 0) > 0 || (a.sec || 0) >= 15) allRounds.push(a);
    });
  }
  if (current) allRounds.push(current);

  const latest = current || allRounds[allRounds.length - 1] || {};
  const mins = Math.max(1, Math.round((latest.sec || 0) / 60));
  const traj = (latest.hist && latest.hist.length) ? latest.hist.join(' -> ') : 'AC';

  let rowsMd = '';
  allRounds.forEach((r, idx) => {
    const rMins = Math.max(1, Math.round((r.sec || 0) / 60));
    const rTraj = (r.hist && r.hist.length) ? r.hist.join('->') : '-';
    rowsMd += `| 第${idx + 1}刷 | ${r.date || '-'} | ${r.hint || '🧠 独立无提示'} | ${r.runs || 0} | ${r.ce || 0}/${r.re || 0}/${r.wa || 0} | ${r.submits || 0} | ${rMins} min | \`${rTraj}\` | ${r.rt || '-'} | ${r.mem || '-'} |\n`;
  });

  let aiSection = '';
  if (latest.aiAnalysis) {
    aiSection = `\n<!-- AI-REVIEW-START -->\n## 🤖 AI 复杂度与工程评审\n\n${latest.aiAnalysis.trim()}\n<!-- AI-REVIEW-END -->\n`;
  }

  return `# [${displayTitle}](${lcUrl})

## 📊 刷题遥测摘要（最新：第 ${roundNum || allRounds.length} 刷）

- **题目 Slug**: \`${slug}\`
- **独立程度**: ${latest.hint || '🧠 独立无提示'}
- **语言**: \`${latest.lang || 'cpp'}\`
- **AC 性能**: 运行用时 **${latest.rt || '-'}** | 内存消耗 **${latest.mem || '-'}**
- **本轮净耗时**: **${mins} 分钟**（自动过滤失焦与 60s 无操作空闲时间）
- **过程轨迹**: \`${traj}\`

## 🔄 多轮刷题历史记录

| 轮次 | 日期 | 独立程度 | 编译次数 | 报错 (CE/RE/WA) | 提交次数 | 净耗时 | 过程轨迹 | 运行用时 | 内存消耗 |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :---: |
${rowsMd}${aiSection}`;
}

function collectSolvedMap(storeObj, latestPayload) {
  const merged = { ...(storeObj || {}) };
  if (latestPayload && latestPayload.slug) {
    const prev = merged[latestPayload.slug] || {};
    merged[latestPayload.slug] = {
      qid: latestPayload.qid || prev.qid || '',
      title: latestPayload.title || prev.title || latestPayload.slug,
      attempts: Array.isArray(latestPayload.attempts) ? latestPayload.attempts : (prev.attempts || []),
      current: latestPayload.current || prev.current || {}
    };
  }

  const solvedById = {};
  const extraSolved = [];

  for (const [slug, entry] of Object.entries(merged)) {
    if (!slug || slug === 'default' || !entry) continue;
    const rounds = [];
    if (Array.isArray(entry.attempts)) rounds.push(...entry.attempts);
    if (entry.current) rounds.push(entry.current);

    const acRounds = rounds.filter((r) => r && (r.last === 'AC' || (Array.isArray(r.hist) && r.hist.includes('AC')) || Boolean(r.code)));
    if (!acRounds.length) continue;

    const latest = acRounds[acRounds.length - 1];
    const rawQid = entry.qid ? Number(String(entry.qid).replace(/\D/g, '')) : (SLUG_TO_QID[slug] || 0);
    const meta = rawQid && NC150_META[rawQid] ? NC150_META[rawQid] : null;
    const folderName = rawQid ? `${String(rawQid).padStart(4, '0')}-${slug}` : slug;
    const langKey = String(latest.lang || 'cpp').toLowerCase();
    const ext = LANG_EXT_MAP[langKey] || langKey || 'cpp';

    const item = {
      qid: rawQid,
      slug,
      folder: folderName,
      solFile: `solution.${ext}`,
      title: meta ? meta[0] : (entry.title || slug),
      diff: meta ? meta[1] : '-',
      topic: meta ? meta[2] : 'Extra / Company',
      isB75: Boolean(meta && meta[4] === 1),
      isNc150: Boolean(meta),
      roundsCount: acRounds.length,
      date: latest.date || '-',
      hint: latest.hint || '🧠 独立无提示',
      mins: Math.max(1, Math.round((latest.sec || 0) / 60)),
      rt: latest.rt || '-',
      mem: latest.mem || '-'
    };

    if (rawQid > 0 && !solvedById[rawQid]) {
      solvedById[rawQid] = item;
    } else {
      extraSolved.push(item);
    }
  }
  return { solvedById, extraSolved };
}

function buildRepoIndexes(storeObj, latestPayload, baseDir) {
  const dirPrefix = baseDir ? `${baseDir}/` : '';
  const { solvedById, extraSolved } = collectSolvedMap(storeObj, latestPayload);

  const allSolvedList = [
    ...Object.values(solvedById),
    ...extraSolved
  ].sort((a, b) => (a.qid || 999999) - (b.qid || 999999));

  const b75Total = Object.values(NC150_META).filter((m) => m[4] === 1).length;
  const b75Done = Object.values(solvedById).filter((s) => s.isB75).length;
  const ncDone = Object.values(solvedById).filter((s) => s.isNc150).length;
  const totalDone = allSolvedList.length;

  const b75Pct = ((b75Done * 100) / b75Total).toFixed(1);
  const ncPct = ((ncDone * 100) / 150).toFixed(1);

  // 1. Root README.md
  const rootLines = [
    '# 🚀 LeetCode Solutions & Telemetry Archive',
    '',
    '> 由 **LC Auto Tracker** 全自动同步归档：每次 AC 自动推送源码、判题性能 Beats、报错轨迹与 AI 复杂度评审。',
    '',
    '## 📊 刷题总进度看板',
    '',
    '| 题单维度 | 已完成 | 总题数 | 完成率 | 快捷导航 |',
    '| :--- | :---: | :---: | :---: | :--- |',
    `| **Blind 75 核心题单** | **${b75Done}** | ${b75Total} | **${b75Pct}%** | [查看 Blind 75 专属清单 →](docs/blind-75.md) |`,
    `| **NeetCode 150 完整题单** | **${ncDone}** | 150 | **${ncPct}%** | [按 18 大题型分类浏览 →](docs/by-topic.md) |`,
    `| **全仓库累计 AC 题目** | **${totalDone}** | — | — | 包含题单外每日一题 / 公司高频题 |`,
    '',
    '## 🧩 各题型完成度速览',
    '',
    '| 所属题型 (Pattern) | 进度 | 完成率 | 所属题型 (Pattern) | 进度 | 完成率 |',
    '| :--- | :---: | :---: | :--- | :---: | :---: |'
  ];

  for (let i = 0; i < TOPIC_ORDER.length; i += 2) {
    const tp1 = TOPIC_ORDER[i];
    const ids1 = Object.entries(NC150_META).filter(([, m]) => m[2] === tp1).map(([id]) => Number(id));
    const d1 = ids1.filter((id) => Boolean(solvedById[id])).length;
    const p1 = `${Math.round((d1 * 100) / ids1.length)}%`;

    if (i + 1 < TOPIC_ORDER.length) {
      const tp2 = TOPIC_ORDER[i + 1];
      const ids2 = Object.entries(NC150_META).filter(([, m]) => m[2] === tp2).map(([id]) => Number(id));
      const d2 = ids2.filter((id) => Boolean(solvedById[id])).length;
      const p2 = `${Math.round((d2 * 100) / ids2.length)}%`;
      rootLines.push(`| [${tp1}](docs/by-topic.md) | ${d1}/${ids1.length} | ${p1} | [${tp2}](docs/by-topic.md) | ${d2}/${ids2.length} | ${p2} |`);
    } else {
      rootLines.push(`| [${tp1}](docs/by-topic.md) | ${d1}/${ids1.length} | ${p1} | — | — | — |`);
    }
  }

  rootLines.push(...[
    '',
    '## 🗂️ 已通过题目总目录（按题号排序）',
    '',
    '| 题号 | 题目名称 | 所属题型 | 题单 | 独立程度 | 轮次 | 最近日期 | AC 性能 (用时 / 内存) | 代码与评审 |',
    '| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |'
  ]);

  for (const s of allSolvedList) {
    const qidDisp = s.qid > 0 ? String(s.qid) : '—';
    const badges = [];
    if (s.isB75) badges.push('`B75`');
    if (s.isNc150) badges.push('`NC150`');
    const badgeStr = badges.length ? badges.join(' ') : '`Extra`';
    const perf = s.rt !== '-' ? `${s.rt} / ${s.mem}` : '-';
    const fPath = `${dirPrefix}${s.folder}`;
    const links = `[Code](${fPath}/${s.solFile}) · [README](${fPath}/README.md)`;
    rootLines.push(`| ${qidDisp} | [${s.title}](https://leetcode.com/problems/${s.slug}/) | ${s.topic} | ${badgeStr} | ${s.hint} | 第${s.roundsCount}刷 | ${s.date} | ${perf} | ${links} |`);
  }

  // 2. docs/by-topic.md
  const topicLines = [
    '# 📚 按题型分类刷题索引 (NeetCode 150 & 扩展题库)',
    '',
    `- **总计已 AC**: **${totalDone}** 题 | **NeetCode 150**: **${ncDone}/150** | **Blind 75**: **${b75Done}/${b75Total}**`,
    '- **返回仓库首页**: [README.md](../README.md) | **Blind 75 专属清单**: [blind-75.md](./blind-75.md)',
    ''
  ];

  for (const tp of TOPIC_ORDER) {
    const tpIds = Object.entries(NC150_META)
      .filter(([, m]) => m[2] === tp)
      .map(([id]) => Number(id));
    const tpDone = tpIds.filter((id) => Boolean(solvedById[id])).length;
    topicLines.push(`## ${tp} (${tpDone}/${tpIds.length})`);
    topicLines.push('');
    topicLines.push('| 状态 | 题号 | 题目名称 | 难度 | 题单标签 | 独立程度 | AC 性能 | 源码与解析 |');
    topicLines.push('| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |');

    for (const qid of tpIds) {
      const [tName, tDiff, , tSlug, tB75] = NC150_META[qid];
      const listBadge = tB75 === 1 ? '`Blind 75` `NC 150`' : '`NC 150`';
      const s = solvedById[qid];
      if (s) {
        const fPath = `../${dirPrefix}${s.folder}`;
        const links = `[Code](${fPath}/${s.solFile}) · [详情](${fPath}/README.md)`;
        topicLines.push(`| ✅ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tDiff} | ${listBadge} | ${s.hint} | ${s.rt} | ${links} |`);
      } else {
        topicLines.push(`| ⬜ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tDiff} | ${listBadge} | — | — | — |`);
      }
    }
    topicLines.push('');
  }

  const extras = allSolvedList.filter((s) => !s.isNc150);
  if (extras.length) {
    topicLines.push(`## Extra / Company High-Frequency (${extras.length})`);
    topicLines.push('');
    topicLines.push('| 状态 | 题号 | 题目名称 | 独立程度 | AC 性能 | 源码与解析 |');
    topicLines.push('| :---: | :---: | :--- | :---: | :---: | :---: |');
    for (const s of extras) {
      const qidDisp = s.qid > 0 ? String(s.qid) : '—';
      const fPath = `../${dirPrefix}${s.folder}`;
      const links = `[Code](${fPath}/${s.solFile}) · [详情](${fPath}/README.md)`;
      topicLines.push(`| ✅ | ${qidDisp} | [${s.title}](https://leetcode.com/problems/${s.slug}/) | ${s.hint} | ${s.rt} | ${links} |`);
    }
    topicLines.push('');
  }

  // 3. docs/blind-75.md
  const b75Lines = [
    '# 🎯 Blind 75 核心通关进度清单',
    '',
    `- **当前进度**: **${b75Done} / ${b75Total}** (${b75Pct}%)`,
    '- **返回仓库首页**: [README.md](../README.md) | **按 18 大题型分类**: [by-topic.md](./by-topic.md)',
    '',
    '| 状态 | 题号 | 题目名称 | 所属题型 | 难度 | 独立程度 | 净耗时 | AC 性能 | 源码与解析 |',
    '| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |'
  ];

  for (const [idStr, meta] of Object.entries(NC150_META)) {
    if (meta[4] !== 1) continue;
    const qid = Number(idStr);
    const [tName, tDiff, tTopic, tSlug] = meta;
    const s = solvedById[qid];
    if (s) {
      const fPath = `../${dirPrefix}${s.folder}`;
      const links = `[Code](${fPath}/${s.solFile}) · [详情](${fPath}/README.md)`;
      b75Lines.push(`| ✅ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tTopic} | ${tDiff} | ${s.hint} | ${s.mins}m | ${s.rt} | ${links} |`);
    } else {
      b75Lines.push(`| ⬜ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tTopic} | ${tDiff} | — | — | — | — |`);
    }
  }

  return {
    rootReadme: rootLines.join('\n') + '\n',
    byTopicMd: topicLines.join('\n'),
    blind75Md: b75Lines.join('\n') + '\n'
  };
}

async function handleGitHubPush(payload, force = false) {
  const settings = await getSettings();
  if (!force && !settings.ghEnabled) {
    return { ok: false, skipped: true, reason: 'GitHub 自动推送未开启' };
  }
  if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
    return { ok: false, error: '请先在扩展弹窗「GitHub & AI」页填写 Token、用户名和仓库名' };
  }
  const { slug, qid, title, current } = payload || {};
  if (!slug || !current || !current.code) {
    return { ok: false, error: '未捕获到 AC 源码，请先在 LeetCode 点击 Submit 并通过后再推送' };
  }

  const baseDir = (settings.ghDir || 'solutions').replace(/^\/+|\/+$/g, '');
  const cleanQid = qid ? String(qid).replace(/\D/g, '') : (SLUG_TO_QID[slug] ? String(SLUG_TO_QID[slug]) : '');
  const folderName = cleanQid ? `${cleanQid.padStart(4, '0')}-${slug}` : slug;
  const folderPath = baseDir ? `${baseDir}/${folderName}` : folderName;
  const langKey = String(current.lang || 'cpp').toLowerCase();
  const ext = LANG_EXT_MAP[langKey] || langKey || 'txt';

  const solPath = `${folderPath}/solution.${ext}`;
  const readmePath = `${folderPath}/README.md`;
  const dispName = cleanQid ? `${cleanQid}. ${title || slug}` : (title || slug);

  await upsertGitHubFile(
    settings,
    solPath,
    current.code,
    `feat(lc): ${dispName} (${current.rt || 'AC'})`
  );

  const readmeMd = buildTelemetryReadme({ ...payload, qid: cleanQid });
  await upsertGitHubFile(
    settings,
    readmePath,
    readmeMd,
    `docs(lc): update telemetry for ${dispName}`
  );

  let readmeUpdated = false;
  if (settings.ghUpdateIndex !== false) {
    const storeSnapshot = (payload && payload.fullStore) ? payload.fullStore : await getStoredRecords();
    const { rootReadme, byTopicMd, blind75Md } = buildRepoIndexes(storeSnapshot, { ...payload, qid: cleanQid }, baseDir);
    await upsertGitHubFile(settings, 'README.md', rootReadme, `docs(index): update progress dashboard after ${dispName}`);
    await upsertGitHubFile(settings, 'docs/by-topic.md', byTopicMd, `docs(index): update by-topic catalog after ${dispName}`);
    await upsertGitHubFile(settings, 'docs/blind-75.md', blind75Md, `docs(index): update Blind 75 checklist after ${dispName}`);
    readmeUpdated = true;
  }

  return { ok: true, path: folderPath, readmeUpdated };
}

async function handleRebuildIndexOnly() {
  const settings = await getSettings();
  if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
    return { ok: false, error: '请先保存 GitHub Token、用户名和仓库名' };
  }
  const baseDir = (settings.ghDir || 'solutions').replace(/^\/+|\/+$/g, '');
  const storeSnapshot = await getStoredRecords();
  const { rootReadme, byTopicMd, blind75Md } = buildRepoIndexes(storeSnapshot, null, baseDir);
  await upsertGitHubFile(settings, 'README.md', rootReadme, 'docs(index): rebuild root README master index');
  await upsertGitHubFile(settings, 'docs/by-topic.md', byTopicMd, 'docs(index): rebuild by-topic classification index');
  await upsertGitHubFile(settings, 'docs/blind-75.md', blind75Md, 'docs(index): rebuild Blind 75 checklist');
  return { ok: true };
}

function buildAiPrompt(payload) {
  const { slug, qid, title, current } = payload || {};
  const r = current || {};
  const dispName = qid ? `${qid}. ${title || slug}` : (title || slug);
  const traj = (r.hist && r.hist.length) ? r.hist.join(' -> ') : '-';
  const codeBlock = r.code
    ? `\n\`\`\`${r.lang || 'cpp'}\n${r.code}\n\`\`\``
    : '\n（注：当前尚未捕获到提交源码，请结合题名分析最优解复杂度）';

  return `请作为资深技术面试官，分析以下 LeetCode 题目与我的 AC 代码（请用中文精炼输出）：

1. **实际时间复杂度**：给出标准 Big-O（如 O(N)、O(N log N)、O(N^2)）与简明推导；
2. **实际空间复杂度**：给出标准 Big-O（区分额外辅助空间）；
3. **最优性诊断**：是否已达理论最优？若非最优请说明优化方向；
4. **C++ 工程与常数项体检**：检查是否存在值传递深拷贝（漏写 &）、容器选型低效、整型溢出或边界隐患；
5. **30 秒面试口述话术**：用一段精炼的话总结算法核心不变量与复杂度结论。

- **题目**: ${dispName} (\`${slug}\`)
- **独立程度**: ${r.hint || '🧠 独立无提示'}
- **判题成绩**: 用时 ${r.rt || '-'} | 内存 ${r.mem || '-'}
- **过程轨迹**: ${traj}
${codeBlock}`;
}

async function handleAiAnalyze(payload) {
  const settings = await getSettings();
  const prompt = buildAiPrompt(payload);

  if (!settings.aiProvider || settings.aiProvider === 'none' || !settings.aiApiKey) {
    return { ok: true, mode: 'prompt', text: prompt };
  }

  const key = settings.aiApiKey.trim();
  const provider = settings.aiProvider;

  if (provider === 'gemini') {
    const model = (settings.aiModel || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    if (!resp.ok) {
      const t = await resp.text();
      throw new Error(`Gemini API ${resp.status}: ${t.slice(0, 120)}`);
    }
    const data = await resp.json();
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!out) throw new Error('Gemini 未返回有效文本');
    return { ok: true, mode: 'api', text: out.trim() };
  }

  if (provider === 'openai' || provider === 'deepseek' || provider === 'glm') {
    const isDs = provider === 'deepseek';
    const isGlm = provider === 'glm';
    const glmUrls = ['https://open.bigmodel.cn/api/paas/v4/chat/completions', 'https://open.bigmodel.cn/api/coding/paas/v4/chat/completions', 'https://api.z.ai/api/paas/v4/chat/completions', 'https://api.z.ai/api/coding/paas/v4/chat/completions'];
    const url = isDs ? 'https://api.deepseek.com/chat/completions' : (isGlm ? glmUrls[0] : 'https://api.openai.com/v1/chat/completions');
    const model = (settings.aiModel || (isDs ? 'deepseek-chat' : (isGlm ? 'glm-5.3-flashx' : 'gpt-4o-mini'))).trim();
    const requestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2
      })
    };
    let resp;
    if (isGlm) {
      let lastErr = 'unknown error';
      resp = null;
      for (const u of glmUrls) {
        const r = await fetch(u, requestInit);
        if (r.ok) { resp = r; break; }
        lastErr = `HTTP ${r.status} at ${u}: ${(await r.text().catch(() => '')).slice(0, 120)}`;
      }
      if (!resp) throw new Error(`glm API failed: ${lastErr}`);
    } else {
      resp = await fetch(url, requestInit);
      if (!resp.ok) {
        const t = await resp.text();
        throw new Error(`${provider} API ${resp.status}: ${t.slice(0, 120)}`);
      }
    }
    const data = await resp.json();
    const out = data?.choices?.[0]?.message?.content;
    if (!out) throw new Error(`${provider} 未返回有效文本`);
    return { ok: true, mode: 'api', text: out.trim() };
  }

  return { ok: true, mode: 'prompt', text: prompt };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'LC_GITHUB_PUSH') {
    handleGitHubPush(msg.payload, Boolean(msg.force))
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (msg.type === 'LC_REBUILD_INDEX') {
    handleRebuildIndexOnly()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (msg.type === 'LC_AI_ANALYZE') {
    handleAiAnalyze(msg.payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (msg.type === 'LC_TEST_GITHUB') {
    getSettings().then(async (settings) => {
      if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
        sendResponse({ ok: false, error: '请填写完整的 Token、用户名和仓库名' });
        return;
      }
      const url = `https://api.github.com/repos/${encodeURIComponent(settings.ghOwner.trim())}/${encodeURIComponent(settings.ghRepo.trim())}`;
      const resp = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${settings.ghToken.trim()}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (resp.ok) {
        const repoData = await resp.json();
        sendResponse({ ok: true, fullName: repoData.full_name, defaultBranch: repoData.default_branch });
      } else {
        sendResponse({ ok: false, error: `连接失败 (${resp.status})，请检查仓库名或 Token 权限` });
      }
    }).catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'LC_DEPLOY_WORKFLOW') {
    getSettings().then(async (settings) => {
      if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
        sendResponse({ ok: false, error: '请先保存 GitHub Token、用户名和仓库名' });
        return;
      }
      await upsertGitHubFile(
        settings,
        '.github/workflows/ai-review.yml',
        WORKFLOW_YAML,
        'ci: add automated AI complexity review & multi-view index builder'
      );
      sendResponse({ ok: true });
    }).catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});