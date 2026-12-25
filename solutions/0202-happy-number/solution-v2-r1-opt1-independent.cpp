class Solution {
public:
    bool isHappy(int n) {
        int curr = n;
        int next = 0;
        unordered_set<int> historyNum;
        while (curr != 1) {
            if(historyNum.count(curr))
                return false;
            historyNum.insert(curr);
            next = 0;
            while (curr != 0) {
                next += (curr % 10) * (curr % 10);
                curr = curr / 10;
            }
            curr = next;
        }
        return true;
    }
};