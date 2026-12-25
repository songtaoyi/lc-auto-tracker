class Solution {
public:
    vector<int> maxSlidingWindow(vector<int>& nums, int k) {
        int size = static_cast<int>(nums.size());
        vector<int> ans(size - k + 1);
        deque<int> q; // store index
        // 数值递减，下标严格递增。
        for (int i = 0; i < size; ++i) {
            if (i >= k && q.front() <= (i - k)) {
                q.pop_front();
            }
            while (!q.empty() && nums[q.back()] <= nums[i]) {
                q.pop_back();
            }
            q.emplace_back(i);
            if (i - k + 1 >= 0)
                ans[i - k + 1] = nums[q.front()];
        }
        return ans;
    }
};