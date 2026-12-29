class Solution {
public:
    int trap(vector<int>& height) {
        int ans = 0;
        vector<int> st;
        st.reserve(height.size());

        for (int i = 0; i < static_cast<int>(height.size()); ++i) {
            while (!st.empty() && height[i] > height[st.back()]) {
                int mid = st.back();
                st.pop_back();
                if (st.empty()) break;

                int left = st.back();
                int w = i - left - 1;
                int h = min(height[left], height[i]) - height[mid];
                ans += w * h;
            }
            st.push_back(i);
        }
        return ans;
    }
};
