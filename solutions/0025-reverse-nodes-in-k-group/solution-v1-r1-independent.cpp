/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode() : val(0), next(nullptr) {}
 *     ListNode(int x) : val(x), next(nullptr) {}
 *     ListNode(int x, ListNode *next) : val(x), next(next) {}
 * };
 */
class Solution {
public:
    ListNode* reverseKGroup(ListNode* head, int k) {
        if (head == nullptr)
            return head;
        ListNode dummy(0, head);
        ListNode* tobeTailInCurrentK = head;
        ListNode* nextKHead = head;
        ListNode* currentKDummyHead = &dummy;

        while (tobeTailInCurrentK != nullptr) {
            int count = 0;
            while (count < k && nextKHead != nullptr) {
                ++count;
                nextKHead = nextKHead->next;
            }
            // if(nextKHead != nullptr)
            //     cout<<nextKHead->val<<endl;
            if (count < k)
                return dummy.next;
            // if(currentKHead->next != nullptr)
            //     currentKHead->next->next = nextKHead;
            // nextEle->next = nullptr;
            count = 1;
            // while (count < k && nextEle != nullptr) {
            while (count<k && tobeTailInCurrentK->next != nullptr) {
                ++count;
                ListNode* temp = tobeTailInCurrentK->next;
                tobeTailInCurrentK->next = temp->next;
                temp->next = currentKDummyHead->next;
                currentKDummyHead->next = temp;
                // currentKHead->next = nextEle;
                // if(count == k-1)
                //     currentKHead = nextEle;
                // nextEle = temp;
            }
            // cout<<currentKDummyHead->val<<" currentKDummyHead"<<endl;
            // cout<<tobeTailInCurrentK->val<<" tobeTailInCurrentK"<<endl;
            // if(tobeTailInCurrentK != nullptr)
            //     cout<<tobeTailInCurrentK->val<<" nextKHead"<<endl;
            currentKDummyHead = tobeTailInCurrentK;
            tobeTailInCurrentK = tobeTailInCurrentK->next;
            // nextEle
            // currentKHead = nextKHead;
        }
        return dummy.next;
    }
};