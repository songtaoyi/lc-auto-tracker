class Solution {
public:
    bool isMatch(string s, string p) {
        if (s.empty() && p.empty())
            return true;
        vector<vector<int>> memo(s.size() + 1, vector<int>(p.size() + 1, -1));
        return dfs(s, p, 0, 0, memo);
    }

private:
    bool dfs(string s, string p, int sIndex, int pIndex,
             vector<vector<int>>& memo) {
        if (memo[sIndex][pIndex] != -1) {
            return memo[sIndex][pIndex];
        }
        bool ans = false;
        cout << "sIndex**: " << sIndex << endl;
        cout << "pIndex**: " << pIndex << endl;
        if (s.size() - 1 < sIndex && p.size() - 1 < pIndex) {
            cout << "sIndex0: " << sIndex << endl;
            cout << "pIndex0: " << pIndex << endl;
            ans = true;
        } else if (p.size() - 1 < pIndex) {
            cout << "sIndex1: " << sIndex << endl;
            cout << "pIndex1: " << pIndex << endl;
            ans = false;
        } else if (s.size() - 1 < sIndex && p[pIndex] == '*')
            ans = dfs(s, p, sIndex, pIndex + 1, memo);
        else if (s.size() - 1 < sIndex && pIndex + 1 < p.size() &&
                 p[pIndex + 1] == '*') {
            cout << "sIndex3: " << sIndex << endl;
            cout << "pIndex3 " << pIndex << endl;
            ans = dfs(s, p, sIndex, pIndex + 2, memo);
        } else if (s.size() - 1 < sIndex && p[pIndex] != '*') {
            cout << "sIndex2: " << sIndex << endl;
            cout << "pIndex2: " << pIndex << endl;
            ans = false;
        }
        else if (p[pIndex] == '.' &&
            (pIndex + 1 >= p.size() || p[pIndex + 1] != '*'))
            ans = dfs(s, p, sIndex + 1, pIndex + 1, memo);
        else if (p[pIndex] == '.' && pIndex + 1 < p.size() && p[pIndex + 1] == '*')
            ans = dfs(s, p, sIndex, pIndex + 1, memo);
        else if (p[pIndex] == '*') {
            bool broke = false;
            for (int i = sIndex; i < s.size(); ++i) {
                char matchChar = p[pIndex - 1];
                cout << "matchChar " << matchChar << endl;
                if (s[i] != matchChar && matchChar != '.'){
                    ans = dfs(s, p, i, pIndex + 1, memo);
                     broke = true;
                    break;
                }
                if ((s[i] == matchChar || matchChar == '.') &&
                    dfs(s, p, i, pIndex + 1, memo)) {
                    cout << "i: " << i << endl;
                    ans = true;
                     broke = true;
                    break;
                }
            }
            if (!ans && !broke) {
                ans = dfs(s, p, s.size(), pIndex + 1, memo);
            }
        }
        else if (p[pIndex] != s[sIndex]) {
            if (pIndex + 1 < p.size() && p[pIndex + 1] == '*') {
                // for (int i = sIndex + 1 ; i < s.size(); ++i) {
                //     if(s[i] != s[sIndex]){
                //         return dfs(s, p, i, pIndex + 2);
                //     }
                //     if(s[i] == s[sIndex] && dfs(s,p, i,pIndex+2))
                //         return true;
                // }
                ans = dfs(s, p, sIndex, pIndex + 2, memo);
            }else 
            //&& (pIndex + 1 == p.size()) || ()
            ans = false;
        }

        else if (pIndex + 1 < p.size() && p[pIndex + 1] == '*' && dfs(s, p, sIndex, pIndex + 2, memo)) {
                ans = true;
        } else {
            cout << "Move to Next char" << endl;
            ans = dfs(s, p, sIndex + 1, pIndex + 1, memo);
        }
        memo[sIndex][pIndex] = ans ? 1 : 0;
        return ans;
    }
};