class Solution {
public:
    int findKthLargest(vector<int>& nums, int k) {
        priority_queue<int, vector<int>, greater<>> pq;
        for(const auto& num: nums){
            if(pq.size()<k)
                pq.emplace(num);
            else if(num >pq.top()){
                pq.emplace(num);
                pq.pop();
            }
        }
        return pq.top();
    }
};